<?php
/**
 * AI SEO Optimizer — License Management
 *
 * Self-contained license key system. Keys are validated using HMAC signatures
 * so they cannot be forged. Generate keys with the built-in CLI command or
 * the admin key generator (for the plugin author only).
 *
 * Key format: AISEO-XXXXX-XXXXX-XXXXX-XXXXX-<signature>
 */

namespace AISEOOptimizer;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

class License {

    /**
     * Secret used to sign license keys. Change this to your own random string
     * before distributing the plugin. Anyone with this secret can generate keys.
     */
    const LICENSE_SECRET = 'ai-seo-2026-change-this-to-your-own-secret';

    /** Option keys */
    const OPT_LICENSE_KEY    = 'ai_seo_license_key';
    const OPT_LICENSE_STATUS = 'ai_seo_license_status';
    const OPT_LICENSE_EMAIL  = 'ai_seo_license_email';
    const OPT_LICENSE_DATE   = 'ai_seo_license_activated';

    /**
     * Check if the plugin has an active license.
     */
    public function is_active() {
        return 'active' === get_option( self::OPT_LICENSE_STATUS, '' );
    }

    /**
     * Get the stored license key (masked for display).
     */
    public function get_masked_key() {
        $key = get_option( self::OPT_LICENSE_KEY, '' );
        if ( empty( $key ) ) {
            return '';
        }
        $len = strlen( $key );
        if ( $len <= 8 ) {
            return str_repeat( '*', $len );
        }
        return substr( $key, 0, 9 ) . str_repeat( '*', $len - 13 ) . substr( $key, -4 );
    }

    /**
     * Get the email associated with the license.
     */
    public function get_email() {
        return get_option( self::OPT_LICENSE_EMAIL, '' );
    }

    /**
     * Get activation date.
     */
    public function get_activation_date() {
        return get_option( self::OPT_LICENSE_DATE, '' );
    }

    /**
     * Activate a license key by verifying its signature.
     *
     * @param string $license_key The key provided by the customer.
     * @param string $email       Optional email from the customer.
     * @return array { success: bool, message: string }
     */
    public function activate( $license_key, $email = '' ) {
        $license_key = strtoupper( sanitize_text_field( trim( $license_key ) ) );

        if ( empty( $license_key ) ) {
            return array( 'success' => false, 'message' => 'Please enter a license key.' );
        }

        // Validate the key format and signature.
        if ( ! self::validate_key( $license_key ) ) {
            return array( 'success' => false, 'message' => 'Invalid license key. Please check your key and try again.' );
        }

        // License is valid — store it.
        update_option( self::OPT_LICENSE_KEY, $license_key );
        update_option( self::OPT_LICENSE_STATUS, 'active' );
        update_option( self::OPT_LICENSE_EMAIL, sanitize_email( $email ) );
        update_option( self::OPT_LICENSE_DATE, current_time( 'mysql' ) );

        return array(
            'success' => true,
            'message' => 'License activated successfully! All features are now unlocked.',
        );
    }

    /**
     * Deactivate the current license.
     */
    public function deactivate() {
        delete_option( self::OPT_LICENSE_KEY );
        delete_option( self::OPT_LICENSE_STATUS );
        delete_option( self::OPT_LICENSE_EMAIL );
        delete_option( self::OPT_LICENSE_DATE );

        return array( 'success' => true, 'message' => 'License deactivated.' );
    }

    /**
     * Generate a new license key (for the plugin author).
     *
     * @return string A signed license key.
     */
    public static function generate_key() {
        // Generate 4 random 5-character segments.
        $segments = array();
        for ( $i = 0; $i < 4; $i++ ) {
            $segments[] = strtoupper( substr( bin2hex( random_bytes( 3 ) ), 0, 5 ) );
        }
        $body = 'AISEO-' . implode( '-', $segments );

        // Sign with HMAC.
        $signature = strtoupper( substr( hash_hmac( 'sha256', $body, self::LICENSE_SECRET ), 0, 8 ) );

        return $body . '-' . $signature;
    }

    /**
     * Validate a license key by checking its HMAC signature.
     *
     * @param string $key The full license key.
     * @return bool True if valid.
     */
    public static function validate_key( $key ) {
        $key = strtoupper( trim( $key ) );

        // Expected format: AISEO-XXXXX-XXXXX-XXXXX-XXXXX-SIGNATURE
        if ( ! preg_match( '/^AISEO-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{5}-[A-Z0-9]{8}$/', $key ) ) {
            return false;
        }

        // Split off the signature (last 8 chars after final dash).
        $last_dash = strrpos( $key, '-' );
        $body      = substr( $key, 0, $last_dash );
        $signature = substr( $key, $last_dash + 1 );

        // Recompute and compare.
        $expected = strtoupper( substr( hash_hmac( 'sha256', $body, self::LICENSE_SECRET ), 0, 8 ) );

        return hash_equals( $expected, $signature );
    }

    /**
     * Re-verify the stored license key is still valid.
     */
    public function verify() {
        $key = get_option( self::OPT_LICENSE_KEY, '' );
        if ( empty( $key ) || ! self::validate_key( $key ) ) {
            update_option( self::OPT_LICENSE_STATUS, '' );
            return false;
        }
        return true;
    }

    /**
     * Remove all license data on uninstall.
     */
    public static function clean_up() {
        delete_option( self::OPT_LICENSE_KEY );
        delete_option( self::OPT_LICENSE_STATUS );
        delete_option( self::OPT_LICENSE_EMAIL );
        delete_option( self::OPT_LICENSE_DATE );
    }
}
