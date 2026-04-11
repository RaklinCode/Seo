<?php
/**
 * Freemius SDK bootstrap. Runs in the global namespace so `so_fs()` is
 * registered as a top-level function as required by Freemius.
 */

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

if ( ! function_exists( 'so_fs' ) ) {
    function so_fs() {
        global $so_fs;

        if ( ! isset( $so_fs ) ) {
            require_once dirname( __FILE__ ) . '/vendor/freemius/start.php';

            $so_fs = fs_dynamic_init( array(
                'id'                  => '27590',
                'slug'                => 'seo-optimizer',
                'type'                => 'plugin',
                'public_key'          => 'pk_d591f14318bbeecc3c6728ade379d',
                'is_premium'          => true,
                'premium_suffix'      => '',
                'has_premium_version' => true,
                'has_addons'          => false,
                'has_paid_plans'      => true,
                'is_org_compliant'    => true,
                'wp_org_gatekeeper'   => 'OA7#BoRiBNqdf52FvzEf!!074aRLPs8fspif$7K1#4u4Csys1fQlCecVcUTOs2mcpeVHi#C2j9d09fOTvbC0HloPT7fFee5WdS3G',
                'menu'                => array(
                    'slug'    => 'ai-seo-dashboard',
                    'support' => false,
                ),
            ) );
        }

        return $so_fs;
    }

    so_fs();
    do_action( 'so_fs_loaded' );
}
