<?php
/**
 * Sitemap Generator — creates, saves, and pings XML sitemaps.
 */

namespace AISEOOptimizer;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

class Sitemap {

    /**
     * Generate an XML sitemap, save it to the uploads directory, and return details.
     *
     * @return array|WP_Error { url: string, xml: string, count: int }
     */
    public function generate() {
        $urls = $this->collect_urls();

        if ( empty( $urls ) ) {
            return new \WP_Error( 'no_urls', __( 'No published content found to generate sitemap.', 'ai-seo-optimizer' ) );
        }

        $xml = $this->build_xml( $urls );

        // Save the sitemap file.
        $upload_dir   = wp_upload_dir();
        $sitemap_path = $upload_dir['basedir'] . '/sitemap.xml';
        $sitemap_url  = $upload_dir['baseurl'] . '/sitemap.xml';

        $written = file_put_contents( $sitemap_path, $xml );

        if ( false === $written ) {
            return new \WP_Error( 'write_failed', __( 'Failed to write sitemap.xml to uploads directory.', 'ai-seo-optimizer' ) );
        }

        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( '[AI SEO] Sitemap generated with ' . count( $urls ) . ' URLs at ' . $sitemap_path );
        }

        return array(
            'url'   => $sitemap_url,
            'xml'   => $xml,
            'count' => count( $urls ),
        );
    }

    /**
     * Collect all URLs that should appear in the sitemap.
     */
    private function collect_urls() {
        $urls = array();

        // Homepage — highest priority.
        $urls[] = array(
            'loc'        => home_url( '/' ),
            'lastmod'    => gmdate( 'Y-m-d' ),
            'changefreq' => 'daily',
            'priority'   => '1.0',
        );

        // Published pages.
        $pages = get_posts( array(
            'post_type'      => 'page',
            'post_status'    => 'publish',
            'posts_per_page' => -1,
            'orderby'        => 'modified',
            'order'          => 'DESC',
        ) );

        foreach ( $pages as $page ) {
            // Skip the homepage if it's set as a static front page.
            if ( (int) get_option( 'page_on_front' ) === $page->ID ) {
                continue;
            }
            $urls[] = array(
                'loc'        => get_permalink( $page ),
                'lastmod'    => get_the_modified_date( 'Y-m-d', $page ),
                'changefreq' => 'weekly',
                'priority'   => '0.8',
            );
        }

        // Published posts.
        $posts = get_posts( array(
            'post_type'      => 'post',
            'post_status'    => 'publish',
            'posts_per_page' => -1,
            'orderby'        => 'modified',
            'order'          => 'DESC',
        ) );

        foreach ( $posts as $post ) {
            $urls[] = array(
                'loc'        => get_permalink( $post ),
                'lastmod'    => get_the_modified_date( 'Y-m-d', $post ),
                'changefreq' => 'monthly',
                'priority'   => '0.7',
            );
        }

        // Custom post types (public, non-built-in).
        $custom_types = get_post_types( array(
            'public'   => true,
            '_builtin' => false,
        ), 'names' );

        foreach ( $custom_types as $cpt ) {
            $cpt_posts = get_posts( array(
                'post_type'      => $cpt,
                'post_status'    => 'publish',
                'posts_per_page' => -1,
                'orderby'        => 'modified',
                'order'          => 'DESC',
            ) );

            foreach ( $cpt_posts as $cpt_post ) {
                $urls[] = array(
                    'loc'        => get_permalink( $cpt_post ),
                    'lastmod'    => get_the_modified_date( 'Y-m-d', $cpt_post ),
                    'changefreq' => 'monthly',
                    'priority'   => '0.6',
                );
            }
        }

        // Category and tag archive pages.
        $categories = get_categories( array( 'hide_empty' => true ) );
        foreach ( $categories as $cat ) {
            $urls[] = array(
                'loc'        => get_category_link( $cat->term_id ),
                'lastmod'    => gmdate( 'Y-m-d' ),
                'changefreq' => 'weekly',
                'priority'   => '0.5',
            );
        }

        $tags = get_tags( array( 'hide_empty' => true ) );
        if ( $tags ) {
            foreach ( $tags as $tag ) {
                $urls[] = array(
                    'loc'        => get_tag_link( $tag->term_id ),
                    'lastmod'    => gmdate( 'Y-m-d' ),
                    'changefreq' => 'weekly',
                    'priority'   => '0.5',
                );
            }
        }

        return $urls;
    }

    /**
     * Build a valid XML sitemap string from URL entries.
     */
    private function build_xml( $urls ) {
        $xml  = '<?xml version="1.0" encoding="UTF-8"?>' . "\n";
        $xml .= '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' . "\n";

        foreach ( $urls as $entry ) {
            $xml .= "  <url>\n";
            $xml .= '    <loc>' . esc_url( $entry['loc'] ) . "</loc>\n";
            $xml .= '    <lastmod>' . esc_html( $entry['lastmod'] ) . "</lastmod>\n";
            $xml .= '    <changefreq>' . esc_html( $entry['changefreq'] ) . "</changefreq>\n";
            $xml .= '    <priority>' . esc_html( $entry['priority'] ) . "</priority>\n";
            $xml .= "  </url>\n";
        }

        $xml .= '</urlset>' . "\n";

        return $xml;
    }

    /**
     * Ping Google with the sitemap URL.
     *
     * @param string $sitemap_url Full URL to the sitemap.
     * @return bool True on successful ping.
     */
    public function ping_google( $sitemap_url ) {
        $ping_url = 'https://www.google.com/ping?sitemap=' . urlencode( $sitemap_url );

        $response = wp_remote_get( $ping_url, array( 'timeout' => 10 ) );

        if ( is_wp_error( $response ) ) {
            if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
                error_log( '[AI SEO] Google ping failed: ' . $response->get_error_message() );
            }
            return false;
        }

        $code = wp_remote_retrieve_response_code( $response );

        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( '[AI SEO] Google ping response: HTTP ' . $code );
        }

        return $code >= 200 && $code < 300;
    }

    /**
     * Ping Bing with the sitemap URL.
     *
     * @param string $sitemap_url Full URL to the sitemap.
     * @return bool True on successful ping.
     */
    public function ping_bing( $sitemap_url ) {
        $ping_url = 'https://www.bing.com/ping?sitemap=' . urlencode( $sitemap_url );

        $response = wp_remote_get( $ping_url, array( 'timeout' => 10 ) );

        if ( is_wp_error( $response ) ) {
            if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
                error_log( '[AI SEO] Bing ping failed: ' . $response->get_error_message() );
            }
            return false;
        }

        $code = wp_remote_retrieve_response_code( $response );

        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( '[AI SEO] Bing ping response: HTTP ' . $code );
        }

        return $code >= 200 && $code < 300;
    }
}
