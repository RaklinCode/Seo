<?php
/**
 * AI SEO Optimizer — Uninstall Script
 *
 * Fired when the plugin is deleted via the WordPress admin.
 * Removes all options, database tables, and per-post meta.
 */

if ( ! defined( 'WP_UNINSTALL_PLUGIN' ) ) {
    exit;
}

global $wpdb;

// Remove plugin options.
$options = array(
    'ai_seo_api_key',
    'ai_seo_auto_audit',
    'ai_seo_email_report',
    'ai_seo_report_email',
    'ai_seo_auto_fix_meta',
    'ai_seo_auto_fix_title',
    'ai_seo_auto_fix_alt',
    'ai_seo_db_version',
);

foreach ( $options as $option ) {
    delete_option( $option );
}

// Drop audit history table.
$table = $wpdb->prefix . 'ai_seo_audit_history';
$wpdb->query( "DROP TABLE IF EXISTS $table" );

// Remove per-post meta fields.
$wpdb->query(
    "DELETE FROM $wpdb->postmeta WHERE meta_key IN ('_ai_seo_meta_desc', '_ai_seo_title')"
);

// Clear scheduled cron events.
wp_clear_scheduled_hook( 'ai_seo_scheduled_audit' );
