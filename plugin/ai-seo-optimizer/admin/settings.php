<?php
/**
 * AI SEO Optimizer — Settings Page
 *
 * Rendered inside the WordPress admin when the user visits AI SEO > Settings.
 */

namespace AISEOOptimizer;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

$auto_audit   = get_option( 'ai_seo_auto_audit', 'disabled' );
$email_report = get_option( 'ai_seo_email_report', 0 );
$report_email = get_option( 'ai_seo_report_email', get_option( 'admin_email' ) );
$auto_fix_meta  = get_option( 'ai_seo_auto_fix_meta', 0 );
$auto_fix_title = get_option( 'ai_seo_auto_fix_title', 0 );
$auto_fix_alt   = get_option( 'ai_seo_auto_fix_alt', 0 );
?>
<div class="wrap ai-seo-wrap">
    <h1><?php esc_html_e( 'AI SEO Optimizer Settings', 'ai-seo-optimizer' ); ?></h1>

    <form method="post" action="" class="ai-seo-settings-form">
        <?php wp_nonce_field( 'ai_seo_settings_nonce' ); ?>

        <!-- Auto-Audit Schedule -->
        <div class="ai-seo-settings-card">
            <h2><?php esc_html_e( 'Automated Audits', 'ai-seo-optimizer' ); ?></h2>
            <table class="form-table">
                <tr>
                    <th scope="row">
                        <label for="ai_seo_auto_audit"><?php esc_html_e( 'Auto-Audit Schedule', 'ai-seo-optimizer' ); ?></label>
                    </th>
                    <td>
                        <select id="ai_seo_auto_audit" name="ai_seo_auto_audit">
                            <option value="disabled" <?php selected( $auto_audit, 'disabled' ); ?>>
                                <?php esc_html_e( 'Disabled', 'ai-seo-optimizer' ); ?>
                            </option>
                            <option value="daily" <?php selected( $auto_audit, 'daily' ); ?>>
                                <?php esc_html_e( 'Daily', 'ai-seo-optimizer' ); ?>
                            </option>
                            <option value="weekly" <?php selected( $auto_audit, 'weekly' ); ?>>
                                <?php esc_html_e( 'Weekly', 'ai-seo-optimizer' ); ?>
                            </option>
                        </select>
                    </td>
                </tr>
            </table>
        </div>

        <!-- Email Reports -->
        <div class="ai-seo-settings-card">
            <h2><?php esc_html_e( 'Email Reports', 'ai-seo-optimizer' ); ?></h2>
            <table class="form-table">
                <tr>
                    <th scope="row"><?php esc_html_e( 'Send Email Reports', 'ai-seo-optimizer' ); ?></th>
                    <td>
                        <label>
                            <input type="checkbox" name="ai_seo_email_report" value="1" <?php checked( $email_report, 1 ); ?> />
                            <?php esc_html_e( 'Send weekly SEO report via email', 'ai-seo-optimizer' ); ?>
                        </label>
                    </td>
                </tr>
                <tr>
                    <th scope="row">
                        <label for="ai_seo_report_email"><?php esc_html_e( 'Report Email', 'ai-seo-optimizer' ); ?></label>
                    </th>
                    <td>
                        <input type="email" id="ai_seo_report_email" name="ai_seo_report_email"
                               class="regular-text" value="<?php echo esc_attr( $report_email ); ?>" />
                    </td>
                </tr>
            </table>
        </div>

        <!-- Auto-Fix Options -->
        <div class="ai-seo-settings-card">
            <h2><?php esc_html_e( 'Auto-Fix Options', 'ai-seo-optimizer' ); ?></h2>
            <p class="description">
                <?php esc_html_e( 'Select which fix types to apply automatically when running a scheduled audit.', 'ai-seo-optimizer' ); ?>
            </p>
            <table class="form-table">
                <tr>
                    <th scope="row"><?php esc_html_e( 'Auto-fix Types', 'ai-seo-optimizer' ); ?></th>
                    <td>
                        <fieldset>
                            <label>
                                <input type="checkbox" name="ai_seo_auto_fix_meta" value="1" <?php checked( $auto_fix_meta, 1 ); ?> />
                                <?php esc_html_e( 'Auto-fix meta descriptions', 'ai-seo-optimizer' ); ?>
                            </label><br>
                            <label>
                                <input type="checkbox" name="ai_seo_auto_fix_title" value="1" <?php checked( $auto_fix_title, 1 ); ?> />
                                <?php esc_html_e( 'Auto-fix SEO titles', 'ai-seo-optimizer' ); ?>
                            </label><br>
                            <label>
                                <input type="checkbox" name="ai_seo_auto_fix_alt" value="1" <?php checked( $auto_fix_alt, 1 ); ?> />
                                <?php esc_html_e( 'Auto-fix image alt text', 'ai-seo-optimizer' ); ?>
                            </label>
                        </fieldset>
                    </td>
                </tr>
            </table>
        </div>

        <?php submit_button( __( 'Save Settings', 'ai-seo-optimizer' ), 'primary', 'ai_seo_save_settings' ); ?>
    </form>
</div>
