<?php
/**
 * AI SEO proxy — sends signals to the SaaS server which calls Gemini.
 *
 * The Gemini API key never lives in the plugin; it stays in the server's .env.
 * Authentication uses the customer's HMAC-signed license key.
 *
 * Override the server URL by defining AI_SEO_SERVER_URL in wp-config.php:
 *   define( 'AI_SEO_SERVER_URL', 'https://your-production-server.com' );
 */

namespace AISEOOptimizer;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

class API {

    /**
     * Return the SaaS server base URL.
     * Reads AI_SEO_SERVER_URL constant if defined, otherwise falls back to localhost.
     */
    private function get_server_url() {
        return defined( 'AI_SEO_SERVER_URL' )
            ? rtrim( AI_SEO_SERVER_URL, '/' )
            : 'http://localhost:3001';
    }

    /**
     * Make a POST request to a plugin proxy endpoint on the SaaS server.
     *
     * @param string $endpoint  Path, e.g. '/api/plugin/analyze'.
     * @param array  $body      Data to JSON-encode as the request body.
     * @param int    $timeout   Request timeout in seconds.
     * @return array|\WP_Error  Decoded JSON on success, WP_Error on failure.
     */
    private function post( $endpoint, $body, $timeout = 120 ) {
        $license_key = $this->get_license_key();
        if ( empty( $license_key ) ) {
            return new \WP_Error( 'no_license', __( 'No active license found.', 'ai-seo-optimizer' ) );
        }

        $url      = $this->get_server_url() . $endpoint;
        $response = wp_remote_post( $url, array(
            'timeout' => $timeout,
            'headers' => array(
                'Content-Type'  => 'application/json',
                'X-License-Key' => $license_key,
            ),
            'body' => wp_json_encode( $body ),
        ) );

        if ( is_wp_error( $response ) ) {
            $this->log_error( 'HTTP error calling ' . $endpoint . ': ' . $response->get_error_message() );
            return $response;
        }

        $code      = wp_remote_retrieve_response_code( $response );
        $body_text = wp_remote_retrieve_body( $response );
        $decoded   = json_decode( $body_text, true );

        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( '[AI SEO] ' . $endpoint . ' → HTTP ' . $code );
        }

        if ( $code < 200 || $code >= 300 ) {
            $msg = ( is_array( $decoded ) && isset( $decoded['error'] ) )
                ? $decoded['error']
                : 'Server error (HTTP ' . $code . ')';
            $this->log_error( $endpoint . ' error: ' . $msg );
            return new \WP_Error( 'server_error', $msg );
        }

        if ( json_last_error() !== JSON_ERROR_NONE ) {
            $this->log_error( 'JSON decode error from ' . $endpoint . ': ' . json_last_error_msg() );
            return new \WP_Error( 'json_error', __( 'Failed to parse server response.', 'ai-seo-optimizer' ) );
        }

        return $decoded;
    }

    /**
     * Return the Freemius license key used as the server auth header.
     */
    private function get_license_key() {
        if ( ! function_exists( 'so_fs' ) ) {
            return '';
        }
        $license = so_fs()->_get_license();
        return ( $license && ! empty( $license->secret_key ) ) ? $license->secret_key : '';
    }

    /**
     * Analyze collected SEO signals via the server proxy.
     *
     * @param array $signals SEO signals from the Auditor.
     * @return array|\WP_Error Structured audit result.
     */
    public function analyze_signals( $signals ) {
        return $this->post( '/api/plugin/analyze', array( 'signals' => $signals ) );
    }

    /**
     * Generate an optimized meta description for a page.
     *
     * @param string $title   The page title.
     * @param string $content The page content.
     * @param string $keyword Target keyword.
     * @return string|\WP_Error Generated meta description.
     */
    public function generate_meta_description( $title, $content, $keyword = '' ) {
        $excerpt = wp_trim_words( wp_strip_all_tags( $content ), 200, '' );
        $prompt  = 'You are an SEO expert. Generate a single, compelling meta description. '
            . 'It must be 150-160 characters, include the target keyword naturally, and encourage clicks. '
            . "Respond with ONLY the meta description — no quotes, no explanation.\n\n"
            . "Title: {$title}\nKeyword: " . ( $keyword ?: '(none)' ) . "\nContent: {$excerpt}";

        $result = $this->post( '/api/plugin/generate', array( 'prompt' => $prompt ), 30 );
        if ( is_wp_error( $result ) ) return $result;
        return sanitize_text_field( trim( $result['text'] ?? '' ) );
    }

    /**
     * Generate an optimized SEO title for a page.
     *
     * @param string $content The page content.
     * @param string $keyword Target keyword.
     * @return string|\WP_Error Generated SEO title.
     */
    public function generate_title( $content, $keyword = '' ) {
        $excerpt = wp_trim_words( wp_strip_all_tags( $content ), 200, '' );
        $prompt  = 'You are an SEO expert. Generate a single, optimized SEO title. '
            . 'It must be 50-60 characters and include the target keyword near the beginning. '
            . "Respond with ONLY the title — no quotes, no explanation.\n\n"
            . "Keyword: " . ( $keyword ?: '(none)' ) . "\nContent: {$excerpt}";

        $result = $this->post( '/api/plugin/generate', array( 'prompt' => $prompt ), 30 );
        if ( is_wp_error( $result ) ) return $result;
        return sanitize_text_field( trim( $result['text'] ?? '' ) );
    }

    /**
     * Generate descriptive alt text for an image.
     *
     * @param string $image_url     URL of the image.
     * @param string $image_context Context about where the image appears.
     * @return string|\WP_Error Generated alt text.
     */
    public function generate_alt_text( $image_url, $image_context = '' ) {
        $prompt = 'You are an SEO and accessibility expert. Generate concise alt text under 125 characters. '
            . "Respond with ONLY the alt text — no quotes, no explanation.\n\n"
            . "Image URL: {$image_url}\nPage context: " . ( $image_context ?: '(none)' );

        $result = $this->post( '/api/plugin/generate', array( 'prompt' => $prompt ), 30 );
        if ( is_wp_error( $result ) ) return $result;
        return sanitize_text_field( trim( $result['text'] ?? '' ) );
    }

    /**
     * Generate a website tagline.
     *
     * @param string $site_title The site title.
     * @return string|\WP_Error Generated tagline.
     */
    public function generate_tagline( $site_title ) {
        $prompt = 'You are an SEO and branding expert. Generate a concise, compelling website tagline. '
            . 'It should be 5-10 words, describe what the site offers, and be memorable. '
            . "Respond with ONLY the tagline — no quotes, no explanation.\n\n"
            . "Site title: {$site_title}";

        $result = $this->post( '/api/plugin/generate', array( 'prompt' => $prompt ), 30 );
        if ( is_wp_error( $result ) ) return $result;
        return sanitize_text_field( trim( $result['text'] ?? '' ) );
    }

    /**
     * Generate an H1 heading for a page.
     *
     * @param string $title   The page title.
     * @param string $content The page content.
     * @return string|\WP_Error Generated H1 text.
     */
    public function generate_h1( $title, $content ) {
        $excerpt = wp_trim_words( wp_strip_all_tags( $content ), 100, '' );
        $prompt  = 'You are an SEO expert. Generate a single H1 heading for this page. '
            . 'It should be clear, descriptive, include the main topic, and be under 70 characters. '
            . "Respond with ONLY the heading text — no HTML tags, no quotes, no explanation.\n\n"
            . "Page title: {$title}\nContent: {$excerpt}";

        $result = $this->post( '/api/plugin/generate', array( 'prompt' => $prompt ), 30 );
        if ( is_wp_error( $result ) ) return $result;
        return sanitize_text_field( trim( $result['text'] ?? '' ) );
    }

    /**
     * Test connectivity to the SaaS server.
     *
     * @return true|\WP_Error True on success, WP_Error on failure.
     */
    public function test_connection() {
        $result = $this->post( '/api/plugin/generate', array( 'prompt' => 'Respond with exactly: CONNECTION_OK' ), 15 );
        if ( is_wp_error( $result ) ) return $result;
        return true;
    }

    /**
     * Log errors to the WordPress debug log when WP_DEBUG is enabled.
     */
    private function log_error( $message ) {
        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( '[AI SEO] ' . $message );
        }
    }
}
