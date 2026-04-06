<?php
/**
 * License Key Generator for AI SEO Optimizer
 *
 * Run this from the command line to generate license keys for customers.
 *
 * Usage:
 *   php generate-keys.php          — Generate 1 key
 *   php generate-keys.php 10       — Generate 10 keys
 */

define( 'ABSPATH', __DIR__ . '/' );
require_once __DIR__ . '/includes/class-license.php';

// Stub WordPress functions used by the class file.
if ( ! function_exists( 'AISEOOptimizer\sanitize_text_field' ) ) {
    // Not needed for key generation, but the file loads clean.
}

$count = isset( $argv[1] ) ? max( 1, intval( $argv[1] ) ) : 1;

echo "\n  AI SEO Optimizer — License Key Generator\n";
echo "  =========================================\n\n";

for ( $i = 0; $i < $count; $i++ ) {
    $key = \AISEOOptimizer\License::generate_key();
    echo "  " . $key . "\n";
}

echo "\n  Generated {$count} key(s). Give one key per customer.\n\n";
