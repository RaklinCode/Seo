<?php
/**
 * AI SEO Optimizer — Admin Dashboard Page
 *
 * Rendered inside the WordPress admin when the user visits AI SEO > Dashboard.
 */

namespace AISEOOptimizer;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}
?>
<div class="wrap ai-seo-wrap">

    <!-- Header -->
    <div class="ai-seo-header">
        <div class="ai-seo-header-left">
            <h1><?php esc_html_e( 'AI SEO Optimizer', 'ai-seo-optimizer' ); ?></h1>
            <p class="ai-seo-tagline"><?php esc_html_e( 'Audit and fix your WordPress SEO with Claude AI', 'ai-seo-optimizer' ); ?></p>
        </div>
        <div class="ai-seo-header-right">
            <span id="ai-seo-last-audit" class="ai-seo-last-audit"></span>
            <select id="ai-seo-post-select" class="ai-seo-post-select">
                <option value=""><?php esc_html_e( 'All posts & pages', 'ai-seo-optimizer' ); ?></option>
                <?php
                $posts = get_posts( array(
                    'post_type'      => array( 'post', 'page' ),
                    'post_status'    => 'publish',
                    'posts_per_page' => 200,
                    'orderby'        => 'title',
                    'order'          => 'ASC',
                ) );
                foreach ( $posts as $p ) {
                    printf(
                        '<option value="%d">[%s] %s</option>',
                        esc_attr( $p->ID ),
                        esc_html( ucfirst( $p->post_type ) ),
                        esc_html( $p->post_title )
                    );
                }
                ?>
            </select>
            <button id="ai-seo-run-audit" class="button button-primary button-hero">
                <span class="dashicons dashicons-admin-tools"></span>
                <?php esc_html_e( 'Fix SEO', 'ai-seo-optimizer' ); ?>
            </button>
        </div>
    </div>

    <!-- Loading overlay shown during audit -->
    <div id="ai-seo-loading" class="ai-seo-loading" style="display:none;">
        <div class="ai-seo-spinner"></div>
        <p id="ai-seo-loading-msg"><?php esc_html_e( 'Auditing your site with Claude AI...', 'ai-seo-optimizer' ); ?></p>
    </div>

    <!-- Score Section -->
    <div id="ai-seo-score-section" class="ai-seo-score-section" style="display:none;">
        <div class="ai-seo-score-ring-wrap">
            <svg class="ai-seo-score-ring" viewBox="0 0 120 120">
                <circle class="ai-seo-ring-bg" cx="60" cy="60" r="54" />
                <circle id="ai-seo-ring-progress" class="ai-seo-ring-progress" cx="60" cy="60" r="54"
                        stroke-dasharray="339.292" stroke-dashoffset="339.292" />
                <text id="ai-seo-score-text" class="ai-seo-score-text" x="60" y="60"
                      dominant-baseline="central" text-anchor="middle">0</text>
            </svg>
        </div>
        <p id="ai-seo-summary" class="ai-seo-summary"></p>
    </div>

    <!-- Category Cards -->
    <div id="ai-seo-categories" class="ai-seo-categories" style="display:none;"></div>

    <!-- Issues Section -->
    <div id="ai-seo-issues-section" class="ai-seo-issues-section" style="display:none;">
        <div class="ai-seo-issues-header">
            <h2><?php esc_html_e( 'Issues', 'ai-seo-optimizer' ); ?></h2>
            <div class="ai-seo-issues-filters">
                <select id="ai-seo-filter-severity">
                    <option value="all"><?php esc_html_e( 'All Severities', 'ai-seo-optimizer' ); ?></option>
                    <option value="critical"><?php esc_html_e( 'Critical', 'ai-seo-optimizer' ); ?></option>
                    <option value="warning"><?php esc_html_e( 'Warning', 'ai-seo-optimizer' ); ?></option>
                    <option value="good"><?php esc_html_e( 'Good', 'ai-seo-optimizer' ); ?></option>
                </select>
                <button id="ai-seo-reverse-changes" class="button" style="background:#dc3545;color:#fff;border-color:#dc3545;">
                    <span class="dashicons dashicons-undo"></span>
                    <?php esc_html_e( 'Reverse Changes', 'ai-seo-optimizer' ); ?>
                </button>
            </div>
        </div>
        <table class="wp-list-table widefat fixed striped" id="ai-seo-issues-table">
            <thead>
                <tr>
                    <th class="ai-seo-col-page"><?php esc_html_e( 'Page', 'ai-seo-optimizer' ); ?></th>
                    <th class="ai-seo-col-issue"><?php esc_html_e( 'Issue', 'ai-seo-optimizer' ); ?></th>
                    <th class="ai-seo-col-severity"><?php esc_html_e( 'Severity', 'ai-seo-optimizer' ); ?></th>
                    <th class="ai-seo-col-fixable"><?php esc_html_e( 'Auto-fixable', 'ai-seo-optimizer' ); ?></th>
                    <th class="ai-seo-col-action"><?php esc_html_e( 'Action', 'ai-seo-optimizer' ); ?></th>
                </tr>
            </thead>
            <tbody id="ai-seo-issues-body"></tbody>
        </table>
    </div>

    <!-- Quick Wins -->
    <div id="ai-seo-quickwins-section" class="ai-seo-quickwins-section" style="display:none;">
        <h2><?php esc_html_e( 'Quick Wins', 'ai-seo-optimizer' ); ?></h2>
        <div id="ai-seo-quickwins" class="ai-seo-quickwins"></div>
    </div>


    <!-- History Section -->
    <div class="ai-seo-history-section">
        <h2><?php esc_html_e( 'Audit History', 'ai-seo-optimizer' ); ?></h2>
        <table class="wp-list-table widefat fixed striped" id="ai-seo-history-table">
            <thead>
                <tr>
                    <th><?php esc_html_e( 'Date', 'ai-seo-optimizer' ); ?></th>
                    <th><?php esc_html_e( 'Score', 'ai-seo-optimizer' ); ?></th>
                    <th><?php esc_html_e( 'Issues Found', 'ai-seo-optimizer' ); ?></th>
                    <th><?php esc_html_e( 'Issues Fixed', 'ai-seo-optimizer' ); ?></th>
                    <th><?php esc_html_e( 'Details', 'ai-seo-optimizer' ); ?></th>
                </tr>
            </thead>
            <tbody id="ai-seo-history-body">
                <tr><td colspan="5"><?php esc_html_e( 'Loading history...', 'ai-seo-optimizer' ); ?></td></tr>
            </tbody>
        </table>
    </div>

    <!-- Toast notification container -->
    <div id="ai-seo-toast-container" class="ai-seo-toast-container"></div>

</div>
