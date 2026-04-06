<?php
/**
 * AI SEO Optimizer — License Activation Page
 *
 * Shown when the plugin has no active license. This is the gate.
 */

namespace AISEOOptimizer;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

$license   = Plugin::instance()->license;
$is_active = $license->is_active();
?>
<div class="wrap ai-seo-wrap">

    <div class="ai-seo-license-page">

        <!-- Logo / Branding -->
        <div class="ai-seo-license-header">
            <span class="dashicons dashicons-chart-area ai-seo-license-icon"></span>
            <h1><?php esc_html_e( 'AI SEO Optimizer', 'ai-seo-optimizer' ); ?></h1>
            <p class="ai-seo-license-subtitle"><?php esc_html_e( 'AI-Powered WordPress SEO Auditing & Fixing', 'ai-seo-optimizer' ); ?></p>
        </div>

        <?php if ( $is_active ) : ?>
            <!-- Active License -->
            <div class="ai-seo-license-card ai-seo-license-active-card">
                <div class="ai-seo-license-status-badge ai-seo-license-badge-active">
                    <span class="dashicons dashicons-yes-alt"></span>
                    <?php esc_html_e( 'License Active', 'ai-seo-optimizer' ); ?>
                </div>
                <table class="ai-seo-license-info-table">
                    <tr>
                        <td><strong><?php esc_html_e( 'License Key:', 'ai-seo-optimizer' ); ?></strong></td>
                        <td><code><?php echo esc_html( $license->get_masked_key() ); ?></code></td>
                    </tr>
                    <?php if ( $license->get_email() ) : ?>
                    <tr>
                        <td><strong><?php esc_html_e( 'Registered To:', 'ai-seo-optimizer' ); ?></strong></td>
                        <td><?php echo esc_html( $license->get_email() ); ?></td>
                    </tr>
                    <?php endif; ?>
                    <tr>
                        <td><strong><?php esc_html_e( 'Activated On:', 'ai-seo-optimizer' ); ?></strong></td>
                        <td><?php echo esc_html( $license->get_activation_date() ); ?></td>
                    </tr>
                </table>
                <p class="description"><?php esc_html_e( 'Your license is active. You have full access to all features.', 'ai-seo-optimizer' ); ?></p>
                <button id="ai-seo-deactivate-license" class="button button-secondary">
                    <?php esc_html_e( 'Deactivate License', 'ai-seo-optimizer' ); ?>
                </button>
            </div>

        <?php else : ?>
            <!-- Activation Form -->
            <div class="ai-seo-license-card">
                <h2><?php esc_html_e( 'Activate Your License', 'ai-seo-optimizer' ); ?></h2>
                <p class="description">
                    <?php esc_html_e( 'Enter the license key you received after purchasing AI SEO Optimizer.', 'ai-seo-optimizer' ); ?>
                </p>

                <div class="ai-seo-license-form">
                    <input type="text" id="ai-seo-license-key" class="ai-seo-license-input"
                           placeholder="<?php esc_attr_e( 'Enter your license key...', 'ai-seo-optimizer' ); ?>"
                           autocomplete="off" spellcheck="false" />
                    <button id="ai-seo-activate-license" class="button button-primary button-hero">
                        <?php esc_html_e( 'Activate License', 'ai-seo-optimizer' ); ?>
                    </button>
                </div>

                <div id="ai-seo-license-message" class="ai-seo-license-message" style="display:none;"></div>
            </div>

            <!-- Purchase CTA -->
            <div class="ai-seo-license-card ai-seo-license-purchase">
                <h2><?php esc_html_e( "Don't have a license yet?", 'ai-seo-optimizer' ); ?></h2>
                <p class="description">
                    <?php esc_html_e( 'Get AI SEO Optimizer for a one-time payment of $20. Pay once, run one full audit and auto-fix on your site.', 'ai-seo-optimizer' ); ?>
                </p>
                <ul class="ai-seo-license-features">
                    <li><span class="dashicons dashicons-yes"></span> <?php esc_html_e( 'AI-powered SEO audit of your entire site', 'ai-seo-optimizer' ); ?></li>
                    <li><span class="dashicons dashicons-yes"></span> <?php esc_html_e( 'One-click auto-fix: meta descriptions, titles & alt text', 'ai-seo-optimizer' ); ?></li>
                    <li><span class="dashicons dashicons-yes"></span> <?php esc_html_e( 'Auto-fix permalink structure, tagline, H1s & robots.txt', 'ai-seo-optimizer' ); ?></li>
                    <li><span class="dashicons dashicons-yes"></span> <?php esc_html_e( 'XML sitemap generation', 'ai-seo-optimizer' ); ?></li>
                    <li><span class="dashicons dashicons-yes"></span> <?php esc_html_e( 'Works alongside Yoast, Rank Math & SEOPress', 'ai-seo-optimizer' ); ?></li>
                </ul>
                <p class="ai-seo-license-note">
                    <?php esc_html_e( 'Enter your license key below to activate the plugin.', 'ai-seo-optimizer' ); ?>
                </p>
                <div style="text-align:center;margin-top:16px;">
                    <?php
                    $checkout_url = defined( 'AI_SEO_CHECKOUT_URL' ) ? AI_SEO_CHECKOUT_URL : '#';
                    $admin_email  = get_option( 'admin_email', '' );
                    if ( $admin_email ) {
                        $checkout_url = add_query_arg( 'email', rawurlencode( $admin_email ), $checkout_url );
                    }
                    ?>
                    <a href="<?php echo esc_url( $checkout_url ); ?>"
                       target="_blank"
                       rel="noopener noreferrer"
                       class="button button-primary button-hero"
                       style="font-size:1.1rem;padding:12px 32px;text-decoration:none;background:#e6501e;border-color:#c44318;">
                        <?php esc_html_e( 'Buy Now — $20 One-Time', 'ai-seo-optimizer' ); ?>
                    </a>
                    <p style="margin-top:8px;font-size:.85rem;color:#666;">
                        <?php esc_html_e( 'Secure checkout via Lemon Squeezy. You will receive your license key instantly after payment.', 'ai-seo-optimizer' ); ?>
                    </p>
                </div>
            </div>

        <?php endif; ?>

    </div>

    <!-- Toast notification container -->
    <div id="ai-seo-toast-container" class="ai-seo-toast-container"></div>

</div>
