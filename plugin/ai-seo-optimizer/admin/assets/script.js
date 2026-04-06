/**
 * AI SEO Optimizer — Admin JavaScript
 *
 * Handles all dashboard interactions: audit, fix, sitemap, history, and UI state.
 */
(function () {
    'use strict';

    /* ─── Config ─── */
    var REST_URL = aiSeo.restUrl;
    var NONCE    = aiSeo.nonce;

    /* ─── State ─── */
    var currentAudit    = null;
    var activeCategory  = null;
    var sitemapUrl      = null;

    /* ─── DOM Ready ─── */
    document.addEventListener('DOMContentLoaded', function () {
        bindEvents();
        loadHistory();
        restoreSavedAudit();
    });

    /* ─── Event Binding ─── */
    function bindEvents() {
        var runBtn = document.getElementById('ai-seo-run-audit');
        if (runBtn) runBtn.addEventListener('click', runAudit);

        var reverseBtn = document.getElementById('ai-seo-reverse-changes');
        if (reverseBtn) reverseBtn.addEventListener('click', reverseChanges);

        var severityFilter = document.getElementById('ai-seo-filter-severity');
        if (severityFilter) severityFilter.addEventListener('change', filterIssues);

        // Test API connection on settings page.
        var testBtn = document.getElementById('ai-seo-test-api');
        if (testBtn) testBtn.addEventListener('click', testApiConnection);

        // License activation.
        var activateBtn = document.getElementById('ai-seo-activate-license');
        if (activateBtn) activateBtn.addEventListener('click', activateLicense);

        var deactivateBtn = document.getElementById('ai-seo-deactivate-license');
        if (deactivateBtn) deactivateBtn.addEventListener('click', deactivateLicense);

        // Allow Enter key to activate license.
        var licenseInput = document.getElementById('ai-seo-license-key');
        if (licenseInput) {
            licenseInput.addEventListener('keydown', function (e) {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    activateLicense();
                }
            });
        }
    }

    /* ─── License Activation ─── */
    function activateLicense() {
        var input   = document.getElementById('ai-seo-license-key');
        var btn     = document.getElementById('ai-seo-activate-license');
        var msgEl   = document.getElementById('ai-seo-license-message');
        var key     = input.value.trim();

        if (!key) {
            showLicenseMessage('Please enter a license key.', 'error');
            return;
        }

        btn.disabled = true;
        btn.textContent = 'Activating...';
        msgEl.style.display = 'none';

        apiFetch('license/activate', 'POST', { license_key: key })
            .then(function (data) {
                if (data.success) {
                    showLicenseMessage(data.message, 'success');
                    // Reload to show full plugin.
                    setTimeout(function () { window.location.reload(); }, 1500);
                } else {
                    showLicenseMessage(data.message, 'error');
                    btn.disabled = false;
                    btn.textContent = 'Activate License';
                }
            })
            .catch(function (err) {
                showLicenseMessage('Activation failed: ' + err.message, 'error');
                btn.disabled = false;
                btn.textContent = 'Activate License';
            });
    }

    /* ─── License Deactivation ─── */
    function deactivateLicense() {
        if (!confirm('Are you sure you want to deactivate your license? You will lose access to all features.')) {
            return;
        }

        var btn = document.getElementById('ai-seo-deactivate-license');
        btn.disabled = true;
        btn.textContent = 'Deactivating...';

        apiFetch('license/deactivate', 'POST')
            .then(function () {
                toast('License deactivated.', 'info');
                setTimeout(function () { window.location.reload(); }, 1000);
            })
            .catch(function (err) {
                toast('Deactivation failed: ' + err.message, 'error');
                btn.disabled = false;
                btn.textContent = 'Deactivate License';
            });
    }

    /* ─── License Message Display ─── */
    function showLicenseMessage(message, type) {
        var msgEl = document.getElementById('ai-seo-license-message');
        if (!msgEl) return;
        msgEl.textContent = message;
        msgEl.className = 'ai-seo-license-message ai-seo-license-message-' + type;
        msgEl.style.display = 'block';
    }

    /* ─── REST Fetch Helper ─── */
    function apiFetch(endpoint, method, body) {
        var options = {
            method: method || 'GET',
            headers: {
                'Content-Type': 'application/json',
                'X-WP-Nonce': NONCE
            }
        };
        if (body) {
            options.body = JSON.stringify(body);
        }
        return fetch(REST_URL + endpoint, options)
            .then(function (res) {
                if (!res.ok) {
                    return res.json().then(function (err) {
                        throw new Error(err.message || 'Request failed');
                    });
                }
                return res.json();
            });
    }

    /* ─── Audit & Fix ─── */
    function runAudit() {
        var loading  = document.getElementById('ai-seo-loading');
        var loadMsg  = document.getElementById('ai-seo-loading-msg');
        var scoreEl  = document.getElementById('ai-seo-score-section');
        var catsEl   = document.getElementById('ai-seo-categories');
        var issuesEl = document.getElementById('ai-seo-issues-section');
        var qwEl     = document.getElementById('ai-seo-quickwins-section');
        var runBtn   = document.getElementById('ai-seo-run-audit');

        loading.style.display = 'block';
        runBtn.disabled = true;
        if (loadMsg) loadMsg.textContent = 'Step 1/2 — Auditing your site with Claude AI...';
        scoreEl.style.display  = 'none';
        catsEl.style.display   = 'none';
        issuesEl.style.display = 'none';
        qwEl.style.display     = 'none';

        var postSelect = document.getElementById('ai-seo-post-select');
        var postId = postSelect ? parseInt(postSelect.value, 10) || 0 : 0;
        var auditBody = postId ? { post_id: postId } : {};

        // Always regenerate sitemap silently at start of audit.
        apiFetch('sitemap', 'POST').catch(function () {});

        apiFetch('audit', 'POST', auditBody)
            .then(function (data) {
                currentAudit = data;
                saveAudit(data, postId);
                renderScore(data);
                renderCategories(data.categories || []);
                renderIssues(data.issues || []);
                renderQuickWins(data.quickWins || []);

                var lastEl = document.getElementById('ai-seo-last-audit');
                if (lastEl) lastEl.textContent = 'Last audit: just now';

                // Auto-fix all fixable issues.
                var fixable = (data.issues || []).filter(function (i) { return i.auto_fixable; });
                if (!fixable.length) {
                    loading.style.display = 'none';
                    runBtn.disabled = false;
                    toast('Audit complete! Score: ' + data.overallScore + '/100. No auto-fixable issues found.', 'success');
                    loadHistory();
                    return;
                }

                if (loadMsg) loadMsg.textContent = 'Step 2/2 — Applying ' + fixable.length + ' fix(es) with Claude AI...';

                apiFetch('fix-all', 'POST', { issues: fixable })
                    .then(function (results) {
                        loading.style.display = 'none';
                        runBtn.disabled = false;

                        var successCount = 0;
                        results.forEach(function (r) {
                            if (r.success) successCount++;
                            // Mark fixed rows in the table.
                            var rows = document.querySelectorAll('#ai-seo-issues-body tr');
                            rows.forEach(function (row) {
                                var idx = parseInt(row.getAttribute('data-index'), 10);
                                var issue = currentAudit.issues[idx];
                                if (issue && issue.id === r.issue_id && r.success) {
                                    var cell = row.querySelector('.ai-seo-action-cell');
                                    if (cell) cell.innerHTML = '<span class="ai-seo-fixed-label">Fixed!</span>';
                                }
                            });
                        });

                        toast('Done! Score: ' + data.overallScore + '/100 — Fixed ' + successCount + ' of ' + fixable.length + ' issue(s) automatically.', 'success');
                        loadHistory();
                    })
                    .catch(function (err) {
                        loading.style.display = 'none';
                        runBtn.disabled = false;
                        toast('Audit done, but auto-fix failed: ' + err.message, 'error');
                        loadHistory();
                    });
            })
            .catch(function (err) {
                loading.style.display = 'none';
                runBtn.disabled = false;
                toast('Audit failed: ' + err.message, 'error');
            });
    }

    /* ─── Render Score Ring ─── */
    function renderScore(data) {
        var section  = document.getElementById('ai-seo-score-section');
        var ring     = document.getElementById('ai-seo-ring-progress');
        var textEl   = document.getElementById('ai-seo-score-text');
        var summary  = document.getElementById('ai-seo-summary');
        var score    = data.overallScore || 0;

        section.style.display = 'block';

        // Circumference = 2 * PI * r (r=54)
        var circumference = 339.292;
        var offset = circumference - (score / 100) * circumference;

        // Set color based on score.
        var color;
        if (score < 50)      color = '#e74c3c';
        else if (score < 70) color = '#f39c12';
        else                 color = '#2ecc71';

        // Animate after a brief delay for visual effect.
        setTimeout(function () {
            ring.style.strokeDashoffset = offset;
            ring.style.stroke = color;
        }, 100);

        // Animate the number.
        animateNumber(textEl, 0, score, 1500);

        summary.textContent = data.summary || '';
    }

    /* ─── Animate Number ─── */
    function animateNumber(element, start, end, duration) {
        var startTime = null;
        function step(timestamp) {
            if (!startTime) startTime = timestamp;
            var progress = Math.min((timestamp - startTime) / duration, 1);
            element.textContent = Math.floor(progress * (end - start) + start);
            if (progress < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
    }

    /* ─── Render Category Cards ─── */
    function renderCategories(categories) {
        var container = document.getElementById('ai-seo-categories');
        container.innerHTML = '';
        container.style.display = 'grid';

        categories.forEach(function (cat) {
            var color;
            if (cat.score < 50)      color = '#e74c3c';
            else if (cat.score < 70) color = '#f39c12';
            else                     color = '#2ecc71';

            var card = document.createElement('div');
            card.className = 'ai-seo-category-card';
            card.setAttribute('data-category', cat.name);
            card.innerHTML =
                '<div class="ai-seo-category-bar">' +
                    '<div class="ai-seo-category-bar-fill" style="width:' + cat.score + '%;background:' + color + ';"></div>' +
                '</div>' +
                '<div class="ai-seo-category-body">' +
                    '<p class="ai-seo-category-name">' + escHtml(cat.name) + '</p>' +
                    '<div class="ai-seo-category-score" style="color:' + color + ';">' + cat.score + '</div>' +
                    '<p class="ai-seo-category-desc">' + escHtml(cat.description) + '</p>' +
                '</div>';

            card.addEventListener('click', function () {
                // Toggle active category filter.
                if (activeCategory === cat.name) {
                    activeCategory = null;
                    card.classList.remove('active');
                } else {
                    // Remove active from all cards.
                    container.querySelectorAll('.ai-seo-category-card').forEach(function (c) {
                        c.classList.remove('active');
                    });
                    activeCategory = cat.name;
                    card.classList.add('active');
                }
                filterIssues();
            });

            container.appendChild(card);
        });
    }

    /* ─── Render Issues Table ─── */
    function renderIssues(issues) {
        var section = document.getElementById('ai-seo-issues-section');
        var tbody   = document.getElementById('ai-seo-issues-body');
        section.style.display = 'block';
        tbody.innerHTML = '';

        if (!issues.length) {
            tbody.innerHTML = '<tr><td colspan="5">No issues found — your SEO looks great!</td></tr>';
            return;
        }

        issues.forEach(function (issue, index) {
            var tr = document.createElement('tr');
            tr.setAttribute('data-severity', issue.severity);
            tr.setAttribute('data-category', issue.category);
            tr.setAttribute('data-index', index);

            var severityClass = 'ai-seo-badge ai-seo-badge-' + issue.severity;

            tr.innerHTML =
                '<td>' + escHtml(issue.page_title || 'Site-wide') + '</td>' +
                '<td>' +
                    '<span class="ai-seo-issue-title">' + escHtml(issue.title) + '</span>' +
                    '<span class="ai-seo-issue-desc">' + escHtml(issue.description) + '</span>' +
                '</td>' +
                '<td><span class="' + severityClass + '">' + escHtml(issue.severity) + '</span></td>' +
                '<td>' + (issue.auto_fixable ? 'Yes' : 'No') + '</td>' +
                '<td class="ai-seo-action-cell">' +
                    (issue.auto_fixable
                        ? '<button class="button ai-seo-fix-btn" data-index="' + index + '">Fix This</button>'
                        : '<span class="ai-seo-issue-desc">Manual fix needed</span>') +
                '</td>';

            tbody.appendChild(tr);
        });

        // Bind fix buttons.
        tbody.querySelectorAll('.ai-seo-fix-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var idx = parseInt(btn.getAttribute('data-index'), 10);
                fixSingleIssue(idx, btn);
            });
        });
    }

    /* ─── Render Quick Wins ─── */
    function renderQuickWins(quickWins) {
        var section   = document.getElementById('ai-seo-quickwins-section');
        var container = document.getElementById('ai-seo-quickwins');

        if (!quickWins.length) {
            section.style.display = 'none';
            return;
        }

        section.style.display = 'block';
        container.innerHTML = '';

        quickWins.forEach(function (qw) {
            var card = document.createElement('div');
            card.className = 'ai-seo-quickwin-card';
            card.innerHTML =
                '<p class="ai-seo-quickwin-action">' + escHtml(qw.action) + '</p>' +
                '<p class="ai-seo-quickwin-impact">Impact: ' + escHtml(qw.impact) + '</p>';
            container.appendChild(card);
        });
    }

    /* ─── Filter Issues by Severity & Category ─── */
    function filterIssues() {
        var severity = document.getElementById('ai-seo-filter-severity').value;
        var rows = document.querySelectorAll('#ai-seo-issues-body tr');

        rows.forEach(function (row) {
            var rowSeverity = row.getAttribute('data-severity');
            var rowCategory = row.getAttribute('data-category');
            var show = true;

            if (severity !== 'all' && rowSeverity !== severity) show = false;
            if (activeCategory && rowCategory !== activeCategory) show = false;

            row.style.display = show ? '' : 'none';
        });
    }

    /* ─── Fix Single Issue ─── */
    function fixSingleIssue(index, btn) {
        if (!currentAudit || !currentAudit.issues[index]) return;

        var issue = currentAudit.issues[index];
        btn.disabled = true;
        btn.textContent = 'Fixing...';

        apiFetch('fix', 'POST', issue)
            .then(function (result) {
                if (result.success) {
                    var cell = btn.closest('.ai-seo-action-cell');
                    cell.innerHTML = '<span class="ai-seo-fixed-label">Fixed!</span>';
                    toast('Fixed: ' + issue.title, 'success');
                } else {
                    btn.disabled = false;
                    btn.textContent = 'Fix This';
                    toast('Failed: ' + (result.message || 'Unknown error'), 'error');
                }
            })
            .catch(function (err) {
                btn.disabled = false;
                btn.textContent = 'Fix This';
                toast('Error: ' + err.message, 'error');
            });
    }

    /* ─── Reverse Changes ─── */
    function reverseChanges() {
        if (!confirm('Are you sure you want to reverse all changes made by AI SEO Optimizer? This will restore original values.')) {
            return;
        }

        var reverseBtn = document.getElementById('ai-seo-reverse-changes');
        reverseBtn.disabled = true;
        reverseBtn.textContent = 'Reversing changes...';

        apiFetch('reverse', 'POST')
            .then(function (result) {
                reverseBtn.disabled = false;
                reverseBtn.innerHTML = '<span class="dashicons dashicons-undo"></span> Reverse Changes';

                if (result.success) {
                    toast('Successfully reversed ' + result.count + ' change(s). Original values restored.', 'success');
                } else {
                    toast(result.message || 'No changes to reverse.', 'info');
                }
            })
            .catch(function (err) {
                reverseBtn.disabled = false;
                reverseBtn.innerHTML = '<span class="dashicons dashicons-undo"></span> Reverse Changes';
                toast('Reverse failed: ' + err.message, 'error');
            });
    }

    /* ─── Load Audit History ─── */
    function loadHistory() {
        var tbody = document.getElementById('ai-seo-history-body');
        if (!tbody) return;

        apiFetch('history', 'GET')
            .then(function (rows) {
                tbody.innerHTML = '';

                if (!rows || !rows.length) {
                    tbody.innerHTML = '<tr><td colspan="5">No audit history yet. Run your first audit!</td></tr>';
                    return;
                }

                rows.forEach(function (row) {
                    var issueCount = row.issues ? row.issues.length : 0;
                    var fixedCount = row.fixed ? row.fixed.length : 0;
                    var tr = document.createElement('tr');

                    tr.innerHTML =
                        '<td>' + escHtml(row.created_at) + '</td>' +
                        '<td><strong>' + row.score + '</strong>/100</td>' +
                        '<td>' + issueCount + '</td>' +
                        '<td>' + fixedCount + '</td>' +
                        '<td><span class="ai-seo-history-toggle" data-id="' + row.id + '">View Details</span></td>';

                    tbody.appendChild(tr);

                    // Expandable details row.
                    var detailTr = document.createElement('tr');
                    detailTr.className = 'ai-seo-history-expanded';
                    detailTr.id = 'ai-seo-history-detail-' + row.id;

                    var issuesSummary = '';
                    if (row.issues && row.issues.length) {
                        issuesSummary = '<ul>';
                        row.issues.forEach(function (iss) {
                            issuesSummary += '<li><strong>' + escHtml(iss.title || 'Issue') + '</strong>';
                            if (iss.severity) issuesSummary += ' <span class="ai-seo-badge ai-seo-badge-' + iss.severity + '">' + escHtml(iss.severity) + '</span>';
                            issuesSummary += '</li>';
                        });
                        issuesSummary += '</ul>';
                    } else {
                        issuesSummary = '<p>No detailed issue data available.</p>';
                    }

                    detailTr.innerHTML =
                        '<td colspan="5"><div class="ai-seo-history-details">' + issuesSummary + '</div></td>';

                    tbody.appendChild(detailTr);
                });

                // Toggle details.
                tbody.querySelectorAll('.ai-seo-history-toggle').forEach(function (toggle) {
                    toggle.addEventListener('click', function () {
                        var id = toggle.getAttribute('data-id');
                        var detail = document.getElementById('ai-seo-history-detail-' + id);
                        if (detail) {
                            detail.style.display = detail.style.display === 'table-row' ? 'none' : 'table-row';
                        }
                    });
                });

                // Show last audit date in header.
                if (rows.length) {
                    var lastEl = document.getElementById('ai-seo-last-audit');
                    if (lastEl) lastEl.textContent = 'Last audit: ' + rows[0].created_at;
                }
            })
            .catch(function () {
                tbody.innerHTML = '<tr><td colspan="5">Failed to load history.</td></tr>';
            });
    }

    /* ─── Test API Connection (Settings Page) ─── */
    function testApiConnection() {
        var btn      = document.getElementById('ai-seo-test-api');
        var resultEl = document.getElementById('ai-seo-test-result');
        btn.disabled = true;
        resultEl.textContent = 'Testing...';
        resultEl.className = '';

        // Save the key first if entered.
        var keyInput = document.getElementById('ai_seo_api_key');
        var body = {};
        if (keyInput && keyInput.value) {
            body.api_key = keyInput.value;
        }

        apiFetch('audit', 'POST')
            .then(function () {
                resultEl.textContent = 'Connection successful!';
                resultEl.className = 'ai-seo-test-success';
                btn.disabled = false;
            })
            .catch(function (err) {
                resultEl.textContent = 'Connection failed: ' + err.message;
                resultEl.className = 'ai-seo-test-error';
                btn.disabled = false;
            });
    }

    /* ─── Toast Notification System ─── */
    function toast(message, type) {
        var container = document.getElementById('ai-seo-toast-container');
        if (!container) return;

        var el = document.createElement('div');
        el.className = 'ai-seo-toast ai-seo-toast-' + (type || 'info');
        el.textContent = message;

        container.appendChild(el);

        // Auto-dismiss after 4 seconds.
        setTimeout(function () {
            el.classList.add('ai-seo-toast-out');
            setTimeout(function () {
                if (el.parentNode) el.parentNode.removeChild(el);
            }, 300);
        }, 4000);
    }

    /* ─── Save / Restore Audit ─── */
    function saveAudit(data, postId) {
        try {
            localStorage.setItem('ai_seo_last_audit', JSON.stringify({ data: data, postId: postId }));
        } catch (e) {}
    }

    function restoreSavedAudit() {
        try {
            var saved = localStorage.getItem('ai_seo_last_audit');
            if (!saved) return;
            var parsed = JSON.parse(saved);
            if (!parsed || !parsed.data) return;

            // Restore dropdown selection.
            var postSelect = document.getElementById('ai-seo-post-select');
            if (postSelect && parsed.postId) {
                postSelect.value = String(parsed.postId);
            }

            currentAudit = parsed.data;
            renderScore(parsed.data);
            renderCategories(parsed.data.categories || []);
            renderIssues(parsed.data.issues || []);
            renderQuickWins(parsed.data.quickWins || []);
            toast('Showing last saved audit. Click "Fix SEO" to run a fresh audit.', 'info');
        } catch (e) {}
    }

    /* ─── HTML Escaping ─── */
    function escHtml(str) {
        if (!str) return '';
        var div = document.createElement('div');
        div.appendChild(document.createTextNode(str));
        return div.innerHTML;
    }

})();
