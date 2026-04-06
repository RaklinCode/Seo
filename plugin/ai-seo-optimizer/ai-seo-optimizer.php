<?php
/**
 * Plugin Name: AI SEO Optimizer
 * Plugin URI: https://example.com/ai-seo-optimizer
 * Description: Automatically audit and fix your WordPress SEO using Claude AI
 * Version: 1.0.0
 * Requires at least: 5.8
 * Requires PHP: 7.4
 * Author: AI SEO Team
 * License: GPL v2 or later
 * License URI: https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain: ai-seo-optimizer
 */

namespace AISEOOptimizer;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

define( 'AI_SEO_VERSION', '1.0.0' );
define( 'AI_SEO_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'AI_SEO_PLUGIN_URL', plugin_dir_url( __FILE__ ) );
define( 'AI_SEO_PLUGIN_BASENAME', plugin_basename( __FILE__ ) );

/**
 * Base URL of the SaaS server's checkout endpoint.
 * Change this to your production server URL before distributing the plugin.
 */
define( 'AI_SEO_CHECKOUT_URL', 'http://localhost:3001/api/plugin/checkout' );

// Load class files.
require_once AI_SEO_PLUGIN_DIR . 'includes/class-license.php';
require_once AI_SEO_PLUGIN_DIR . 'includes/class-api.php';
require_once AI_SEO_PLUGIN_DIR . 'includes/class-auditor.php';
require_once AI_SEO_PLUGIN_DIR . 'includes/class-fixer.php';
require_once AI_SEO_PLUGIN_DIR . 'includes/class-sitemap.php';

/**
 * Main plugin class orchestrating all functionality.
 */
class Plugin {

    /** @var Plugin|null Singleton instance */
    private static $instance = null;

    /** @var API */
    public $api;

    /** @var Auditor */
    public $auditor;

    /** @var Fixer */
    public $fixer;

    /** @var License */
    public $license;

    /** @var Sitemap */
    public $sitemap;

    /**
     * Get singleton instance.
     */
    public static function instance() {
        if ( null === self::$instance ) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    /**
     * Constructor — wire up all hooks.
     */
    private function __construct() {
        $this->license = new License();
        $this->api     = new API();
        $this->auditor = new Auditor();
        $this->fixer   = new Fixer();
        $this->sitemap = new Sitemap();

        add_action( 'admin_menu', array( $this, 'register_admin_menu' ) );
        add_action( 'admin_enqueue_scripts', array( $this, 'enqueue_admin_assets' ) );
        add_action( 'rest_api_init', array( $this, 'register_rest_routes' ) );

        // Only enable features when license is active.
        if ( $this->license->is_active() ) {
            add_action( 'wp_head', array( $this->fixer, 'add_meta_description_output' ) );
            add_action( 'ai_seo_scheduled_audit', array( $this, 'run_scheduled_audit' ) );
            add_filter( 'cron_schedules', array( $this, 'add_cron_schedules' ) );
        }

        // Weekly license re-verification.
        add_action( 'ai_seo_license_check', array( $this->license, 'verify' ) );
    }

    /**
     * Plugin activation: create database table and schedule cron if needed.
     */
    public static function activate() {
        global $wpdb;
        $table   = $wpdb->prefix . 'ai_seo_audit_history';
        $charset = $wpdb->get_charset_collate();

        $sql = "CREATE TABLE $table (
            id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
            url varchar(2083) NOT NULL DEFAULT '',
            score tinyint(3) unsigned NOT NULL DEFAULT 0,
            issues_json longtext NOT NULL,
            fixed_json longtext NOT NULL,
            created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY score (score),
            KEY created_at (created_at)
        ) $charset;";

        require_once ABSPATH . 'wp-admin/includes/upgrade.php';
        dbDelta( $sql );

        // Store DB version for future migrations.
        update_option( 'ai_seo_db_version', AI_SEO_VERSION );

        // Schedule weekly license verification.
        if ( ! wp_next_scheduled( 'ai_seo_license_check' ) ) {
            wp_schedule_event( time(), 'weekly', 'ai_seo_license_check' );
        }
    }

    /**
     * Plugin deactivation: clear scheduled cron but keep data.
     */
    public static function deactivate() {
        wp_clear_scheduled_hook( 'ai_seo_scheduled_audit' );
        wp_clear_scheduled_hook( 'ai_seo_license_check' );
    }

    /**
     * Plugin uninstall: offer to delete data (handled via uninstall.php pattern).
     */
    public static function uninstall() {
        global $wpdb;

        // Remove license data.
        License::clean_up();

        // Remove options.
        delete_option( 'ai_seo_api_key' );
        delete_option( 'ai_seo_auto_audit' );
        delete_option( 'ai_seo_email_report' );
        delete_option( 'ai_seo_report_email' );
        delete_option( 'ai_seo_auto_fix_meta' );
        delete_option( 'ai_seo_auto_fix_title' );
        delete_option( 'ai_seo_auto_fix_alt' );
        delete_option( 'ai_seo_db_version' );

        // Drop audit history table.
        $table = $wpdb->prefix . 'ai_seo_audit_history';
        $wpdb->query( "DROP TABLE IF EXISTS $table" );

        // Remove per-post meta.
        $wpdb->query( "DELETE FROM $wpdb->postmeta WHERE meta_key IN ('_ai_seo_meta_desc','_ai_seo_title')" );
    }

    /**
     * Register admin menu pages.
     */
    public function register_admin_menu() {
        add_menu_page(
            __( 'AI SEO Optimizer', 'ai-seo-optimizer' ),
            __( 'AI SEO', 'ai-seo-optimizer' ),
            'manage_options',
            'ai-seo-dashboard',
            $this->license->is_active() ? array( $this, 'render_dashboard' ) : array( $this, 'render_license' ),
            'dashicons-chart-area',
            30
        );

        // Only show sub-pages when license is active.
        if ( $this->license->is_active() ) {
            add_submenu_page(
                'ai-seo-dashboard',
                __( 'Settings', 'ai-seo-optimizer' ),
                __( 'Settings', 'ai-seo-optimizer' ),
                'manage_options',
                'ai-seo-settings',
                array( $this, 'render_settings' )
            );

            add_submenu_page(
                'ai-seo-dashboard',
                __( 'License', 'ai-seo-optimizer' ),
                __( 'License', 'ai-seo-optimizer' ),
                'manage_options',
                'ai-seo-license',
                array( $this, 'render_license' )
            );
        }
    }

    /**
     * Enqueue admin CSS and JS only on plugin pages.
     */
    public function enqueue_admin_assets( $hook ) {
        if ( ! in_array( $hook, array( 'toplevel_page_ai-seo-dashboard', 'ai-seo_page_ai-seo-settings', 'ai-seo_page_ai-seo-license' ), true ) ) {
            return;
        }

        wp_enqueue_style(
            'ai-seo-admin',
            AI_SEO_PLUGIN_URL . 'admin/assets/style.css',
            array(),
            AI_SEO_VERSION
        );

        wp_enqueue_script(
            'ai-seo-admin',
            AI_SEO_PLUGIN_URL . 'admin/assets/script.js',
            array(),
            AI_SEO_VERSION,
            true
        );

        wp_localize_script( 'ai-seo-admin', 'aiSeo', array(
            'restUrl' => esc_url_raw( rest_url( 'ai-seo/v1/' ) ),
            'nonce'   => wp_create_nonce( 'wp_rest' ),
        ) );
    }

    /**
     * Register all REST API routes.
     */
    public function register_rest_routes() {
        $namespace = 'ai-seo/v1';

        // Trigger a full SEO audit.
        register_rest_route( $namespace, '/audit', array(
            'methods'             => 'POST',
            'callback'            => array( $this, 'rest_audit' ),
            'permission_callback' => array( $this, 'check_permissions' ),
        ) );

        // Apply a single fix.
        register_rest_route( $namespace, '/fix', array(
            'methods'             => 'POST',
            'callback'            => array( $this, 'rest_fix' ),
            'permission_callback' => array( $this, 'check_permissions' ),
        ) );

        // Apply all auto-fixable issues.
        register_rest_route( $namespace, '/fix-all', array(
            'methods'             => 'POST',
            'callback'            => array( $this, 'rest_fix_all' ),
            'permission_callback' => array( $this, 'check_permissions' ),
        ) );

        // Reverse all changes.
        register_rest_route( $namespace, '/reverse', array(
            'methods'             => 'POST',
            'callback'            => array( $this, 'rest_reverse' ),
            'permission_callback' => array( $this, 'check_permissions' ),
        ) );

        // Retrieve audit history.
        register_rest_route( $namespace, '/history', array(
            'methods'             => 'GET',
            'callback'            => array( $this, 'rest_history' ),
            'permission_callback' => array( $this, 'check_permissions' ),
        ) );

        // Generate and save an XML sitemap.
        register_rest_route( $namespace, '/sitemap', array(
            'methods'             => 'POST',
            'callback'            => array( $this, 'rest_sitemap' ),
            'permission_callback' => array( $this, 'check_permissions' ),
        ) );

        // License activation.
        register_rest_route( $namespace, '/license/activate', array(
            'methods'             => 'POST',
            'callback'            => array( $this, 'rest_license_activate' ),
            'permission_callback' => array( $this, 'check_permissions' ),
        ) );

        // License deactivation.
        register_rest_route( $namespace, '/license/deactivate', array(
            'methods'             => 'POST',
            'callback'            => array( $this, 'rest_license_deactivate' ),
            'permission_callback' => array( $this, 'check_permissions' ),
        ) );
    }

    /**
     * Permission callback: require manage_options capability.
     */
    public function check_permissions() {
        return current_user_can( 'manage_options' );
    }

    /**
     * REST: Activate license.
     */
    public function rest_license_activate( \WP_REST_Request $request ) {
        $params = $request->get_json_params();
        $key    = isset( $params['license_key'] ) ? $params['license_key'] : '';
        $result = $this->license->activate( $key );
        return rest_ensure_response( $result );
    }

    /**
     * REST: Deactivate license.
     */
    public function rest_license_deactivate( \WP_REST_Request $request ) {
        $result = $this->license->deactivate();
        return rest_ensure_response( $result );
    }

    /**
     * REST: Run a full SEO audit.
     */
    public function rest_audit( \WP_REST_Request $request ) {
        if ( ! $this->license->is_active() ) {
            return new \WP_Error( 'no_license', __( 'A valid license is required.', 'ai-seo-optimizer' ), array( 'status' => 403 ) );
        }

        // Collect signals — optionally scoped to a single post.
        $params  = $request->get_json_params();
        $post_id = isset( $params['post_id'] ) ? absint( $params['post_id'] ) : 0;
        $signals = $this->auditor->collect_signals( $post_id );

        // Send signals to Claude for analysis.
        $result = $this->api->analyze_signals( $signals );

        if ( is_wp_error( $result ) ) {
            return $result;
        }

        // Save audit to history table.
        $this->save_audit( $result );

        return rest_ensure_response( $result );
    }

    /**
     * REST: Fix a single issue.
     */
    public function rest_fix( \WP_REST_Request $request ) {
        if ( ! $this->license->is_active() ) {
            return new \WP_Error( 'no_license', __( 'A valid license is required.', 'ai-seo-optimizer' ), array( 'status' => 403 ) );
        }

        $issue = $request->get_json_params();

        if ( empty( $issue['fix_type'] ) ) {
            return new \WP_Error( 'missing_fix', __( 'No fix type provided.', 'ai-seo-optimizer' ), array( 'status' => 400 ) );
        }

        $result = $this->apply_single_fix( $issue );

        return rest_ensure_response( $result );
    }

    /**
     * REST: Fix all auto-fixable issues.
     */
    public function rest_fix_all( \WP_REST_Request $request ) {
        if ( ! $this->license->is_active() ) {
            return new \WP_Error( 'no_license', __( 'A valid license is required.', 'ai-seo-optimizer' ), array( 'status' => 403 ) );
        }

        $params = $request->get_json_params();
        $issues = isset( $params['issues'] ) ? $params['issues'] : array();

        if ( empty( $issues ) ) {
            return new \WP_Error( 'no_issues', __( 'No issues provided.', 'ai-seo-optimizer' ), array( 'status' => 400 ) );
        }

        $results = array();
        foreach ( $issues as $issue ) {
            if ( empty( $issue['auto_fixable'] ) ) {
                continue;
            }
            $results[] = $this->apply_single_fix( $issue );
        }

        return rest_ensure_response( $results );
    }

    /**
     * REST: Reverse all changes made by the plugin.
     */
    public function rest_reverse( \WP_REST_Request $request ) {
        $result = $this->fixer->reverse_all();
        return rest_ensure_response( $result );
    }

    /**
     * REST: Get audit history.
     */
    public function rest_history( \WP_REST_Request $request ) {
        global $wpdb;
        $table = $wpdb->prefix . 'ai_seo_audit_history';

        $rows = $wpdb->get_results(
            "SELECT id, url, score, issues_json, fixed_json, created_at FROM $table ORDER BY created_at DESC LIMIT 50",
            ARRAY_A
        );

        // Decode JSON fields.
        foreach ( $rows as &$row ) {
            $row['issues'] = json_decode( $row['issues_json'], true );
            $row['fixed']  = json_decode( $row['fixed_json'], true );
            unset( $row['issues_json'], $row['fixed_json'] );
        }

        return rest_ensure_response( $rows );
    }

    /**
     * REST: Generate XML sitemap.
     */
    public function rest_sitemap( \WP_REST_Request $request ) {
        $result = $this->sitemap->generate();

        if ( is_wp_error( $result ) ) {
            return $result;
        }

        return rest_ensure_response( $result );
    }

    /**
     * Apply a single fix based on the issue type.
     */
    private function apply_single_fix( $issue ) {
        $fix_type  = sanitize_text_field( $issue['fix_type'] );
        $fix_value = isset( $issue['fix_value'] ) ? $issue['fix_value'] : '';
        $page_id   = isset( $issue['page_id'] ) ? absint( $issue['page_id'] ) : 0;
        $issue_id  = isset( $issue['id'] ) ? sanitize_text_field( $issue['id'] ) : '';

        switch ( $fix_type ) {
            case 'meta_description':
                // Generate via API if no fix value provided.
                if ( empty( $fix_value ) && $page_id ) {
                    $post    = get_post( $page_id );
                    $keyword = isset( $issue['keyword'] ) ? sanitize_text_field( $issue['keyword'] ) : '';
                    $fix_value = $this->api->generate_meta_description( $post->post_title, $post->post_content, $keyword );
                    if ( is_wp_error( $fix_value ) ) {
                        return array( 'issue_id' => $issue_id, 'success' => false, 'message' => $fix_value->get_error_message() );
                    }
                }
                $success = $this->fixer->fix_meta_description( $page_id, $fix_value );
                return array( 'issue_id' => $issue_id, 'success' => $success, 'message' => $success ? 'Meta description updated.' : 'Failed to update meta description.' );

            case 'seo_title':
                if ( empty( $fix_value ) && $page_id ) {
                    $post    = get_post( $page_id );
                    $keyword = isset( $issue['keyword'] ) ? sanitize_text_field( $issue['keyword'] ) : '';
                    $fix_value = $this->api->generate_title( $post->post_content, $keyword );
                    if ( is_wp_error( $fix_value ) ) {
                        return array( 'issue_id' => $issue_id, 'success' => false, 'message' => $fix_value->get_error_message() );
                    }
                }
                $success = $this->fixer->fix_seo_title( $page_id, $fix_value );
                return array( 'issue_id' => $issue_id, 'success' => $success, 'message' => $success ? 'SEO title updated.' : 'Failed to update SEO title.' );

            case 'alt_text':
                $attachment_id = isset( $issue['attachment_id'] ) ? absint( $issue['attachment_id'] ) : 0;
                if ( empty( $fix_value ) && $attachment_id ) {
                    $image_url     = wp_get_attachment_url( $attachment_id );
                    $image_context = isset( $issue['page_title'] ) ? sanitize_text_field( $issue['page_title'] ) : '';
                    $fix_value     = $this->api->generate_alt_text( $image_url, $image_context );
                    if ( is_wp_error( $fix_value ) ) {
                        return array( 'issue_id' => $issue_id, 'success' => false, 'message' => $fix_value->get_error_message() );
                    }
                }
                $success = $this->fixer->fix_image_alt( $attachment_id, $fix_value );
                return array( 'issue_id' => $issue_id, 'success' => $success, 'message' => $success ? 'Alt text updated.' : 'Failed to update alt text.' );

            case 'sitemap':
                $result = $this->sitemap->generate();
                $success = ! is_wp_error( $result );
                return array( 'issue_id' => $issue_id, 'success' => $success, 'message' => $success ? 'Sitemap generated.' : $result->get_error_message() );

            case 'permalink':
                $success = $this->fixer->fix_permalink_structure();
                return array( 'issue_id' => $issue_id, 'success' => $success, 'message' => $success ? 'Permalink structure updated to /%postname%/.' : 'Failed to update permalink structure.' );

            case 'tagline':
                if ( empty( $fix_value ) ) {
                    $fix_value = $this->api->generate_tagline( get_bloginfo( 'name' ) );
                    if ( is_wp_error( $fix_value ) ) {
                        return array( 'issue_id' => $issue_id, 'success' => false, 'message' => $fix_value->get_error_message() );
                    }
                }
                $success = $this->fixer->fix_tagline( $fix_value );
                return array( 'issue_id' => $issue_id, 'success' => $success, 'message' => $success ? 'Tagline updated.' : 'Failed to update tagline.' );

            case 'h1_heading':
                if ( empty( $fix_value ) && $page_id ) {
                    $post = get_post( $page_id );
                    $fix_value = $this->api->generate_h1( $post->post_title, $post->post_content );
                    if ( is_wp_error( $fix_value ) ) {
                        return array( 'issue_id' => $issue_id, 'success' => false, 'message' => $fix_value->get_error_message() );
                    }
                }
                $success = $this->fixer->fix_missing_h1( $page_id, $fix_value );
                return array( 'issue_id' => $issue_id, 'success' => $success, 'message' => $success ? 'H1 heading added.' : 'Failed to add H1 heading.' );

            case 'robots_txt':
                $success = $this->fixer->fix_robots_txt();
                return array( 'issue_id' => $issue_id, 'success' => $success, 'message' => $success ? 'robots.txt created.' : 'Failed to create robots.txt.' );

            default:
                return array( 'issue_id' => $issue_id, 'success' => false, 'message' => 'This issue requires manual intervention.' );
        }
    }

    /**
     * Save an audit result to the history database table.
     */
    private function save_audit( $result ) {
        global $wpdb;
        $table = $wpdb->prefix . 'ai_seo_audit_history';

        $wpdb->insert( $table, array(
            'url'         => home_url(),
            'score'       => isset( $result['overallScore'] ) ? absint( $result['overallScore'] ) : 0,
            'issues_json' => wp_json_encode( isset( $result['issues'] ) ? $result['issues'] : array() ),
            'fixed_json'  => wp_json_encode( array() ),
            'created_at'  => current_time( 'mysql' ),
        ), array( '%s', '%d', '%s', '%s', '%s' ) );
    }

    /**
     * Stub — API key is hardcoded in class-api.php, not stored in DB.
     */
    public function get_api_key() {
        return '';
    }

    /**
     * Encrypt a string using WordPress auth keys.
     */
    private function encrypt( $plaintext ) {
        if ( empty( $plaintext ) ) {
            return '';
        }
        $key    = wp_salt( 'auth' );
        $iv_len = openssl_cipher_iv_length( 'aes-256-cbc' );
        $iv     = openssl_random_pseudo_bytes( $iv_len );
        $cipher = openssl_encrypt( $plaintext, 'aes-256-cbc', $key, 0, $iv );
        return base64_encode( $iv . '::' . $cipher );
    }

    /**
     * Decrypt a string using WordPress auth keys.
     */
    private function decrypt( $ciphertext ) {
        if ( empty( $ciphertext ) ) {
            return '';
        }
        $key  = wp_salt( 'auth' );
        $data = base64_decode( $ciphertext );
        $parts = explode( '::', $data, 2 );
        if ( count( $parts ) !== 2 ) {
            return '';
        }
        list( $iv, $cipher ) = $parts;
        return openssl_decrypt( $cipher, 'aes-256-cbc', $key, 0, $iv );
    }

    /**
     * Add custom cron schedules for weekly audits.
     */
    public function add_cron_schedules( $schedules ) {
        $schedules['ai_seo_weekly'] = array(
            'interval' => WEEK_IN_SECONDS,
            'display'  => __( 'Once Weekly', 'ai-seo-optimizer' ),
        );
        return $schedules;
    }

    /**
     * Run a scheduled audit via WP-Cron.
     */
    public function run_scheduled_audit() {
        $api_key = $this->get_api_key();
        if ( empty( $api_key ) ) {
            return;
        }

        $signals = $this->auditor->collect_signals();
        $result  = $this->api->analyze_signals( $signals );

        if ( ! is_wp_error( $result ) ) {
            $this->save_audit( $result );
        }
    }

    /**
     * Render the license activation page.
     */
    public function render_license() {
        include AI_SEO_PLUGIN_DIR . 'admin/license.php';
    }

    /**
     * Render the main dashboard page.
     */
    public function render_dashboard() {
        include AI_SEO_PLUGIN_DIR . 'admin/dashboard.php';
    }

    /**
     * Render the settings page.
     */
    public function render_settings() {
        // Handle settings save.
        if ( isset( $_POST['ai_seo_save_settings'] ) && check_admin_referer( 'ai_seo_settings_nonce' ) ) {
            // Auto-audit schedule.
            $schedule = isset( $_POST['ai_seo_auto_audit'] ) ? sanitize_text_field( $_POST['ai_seo_auto_audit'] ) : 'disabled';
            update_option( 'ai_seo_auto_audit', $schedule );

            // Update cron schedule.
            wp_clear_scheduled_hook( 'ai_seo_scheduled_audit' );
            if ( 'daily' === $schedule ) {
                wp_schedule_event( time(), 'daily', 'ai_seo_scheduled_audit' );
            } elseif ( 'weekly' === $schedule ) {
                wp_schedule_event( time(), 'ai_seo_weekly', 'ai_seo_scheduled_audit' );
            }

            // Email report settings.
            $email_report = isset( $_POST['ai_seo_email_report'] ) ? 1 : 0;
            update_option( 'ai_seo_email_report', $email_report );
            if ( isset( $_POST['ai_seo_report_email'] ) ) {
                update_option( 'ai_seo_report_email', sanitize_email( $_POST['ai_seo_report_email'] ) );
            }

            // Auto-fix toggles.
            update_option( 'ai_seo_auto_fix_meta', isset( $_POST['ai_seo_auto_fix_meta'] ) ? 1 : 0 );
            update_option( 'ai_seo_auto_fix_title', isset( $_POST['ai_seo_auto_fix_title'] ) ? 1 : 0 );
            update_option( 'ai_seo_auto_fix_alt', isset( $_POST['ai_seo_auto_fix_alt'] ) ? 1 : 0 );

            echo '<div class="notice notice-success is-dismissible"><p>' . esc_html__( 'Settings saved.', 'ai-seo-optimizer' ) . '</p></div>';
        }

        include AI_SEO_PLUGIN_DIR . 'admin/settings.php';
    }
}

// Register activation, deactivation, and uninstall hooks.
register_activation_hook( __FILE__, array( __NAMESPACE__ . '\\Plugin', 'activate' ) );
register_deactivation_hook( __FILE__, array( __NAMESPACE__ . '\\Plugin', 'deactivate' ) );
register_uninstall_hook( __FILE__, array( __NAMESPACE__ . '\\Plugin', 'uninstall' ) );

// Boot the plugin.
Plugin::instance();
