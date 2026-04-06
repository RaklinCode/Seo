<?php
/**
 * SEO Auditor — collects all on-page and site-wide SEO signals.
 */

namespace AISEOOptimizer;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

class Auditor {

    /**
     * Collect SEO signals from the WordPress site.
     *
     * @param int $post_id Optional. When non-zero, only collect signals for that post/page.
     * @return array Structured signal data plus site-wide checks.
     */
    public function collect_signals( $post_id = 0 ) {
        return array(
            'site'  => $this->collect_site_signals(),
            'pages' => $this->collect_page_signals( $post_id ),
        );
    }

    /**
     * Collect site-wide SEO signals (sitemap, robots, SSL, etc.).
     */
    private function collect_site_signals() {
        $signals = array(
            'site_url'        => home_url(),
            'site_title'      => get_bloginfo( 'name' ),
            'tagline'         => get_bloginfo( 'description' ),
            'has_site_title'  => ! empty( get_bloginfo( 'name' ) ),
            'has_tagline'     => ! empty( get_bloginfo( 'description' ) ) && 'Just another WordPress site' !== get_bloginfo( 'description' ),
            'is_ssl'          => is_ssl(),
            'has_sitemap'     => $this->check_sitemap(),
            'has_robots'      => $this->check_robots(),
            'active_seo_plugin' => $this->detect_seo_plugin(),
            'permalink_structure' => get_option( 'permalink_structure' ),
            'blog_public'     => (bool) get_option( 'blog_public' ),
            'total_posts'     => (int) wp_count_posts( 'post' )->publish,
            'total_pages'     => (int) wp_count_posts( 'page' )->publish,
        );

        return $signals;
    }

    /**
     * Collect per-page/post SEO signals.
     *
     * @param int $post_id When non-zero, only collect signals for that post/page.
     */
    private function collect_page_signals( $post_id = 0 ) {
        $pages = array();

        $args = array(
            'post_type'      => array( 'post', 'page' ),
            'post_status'    => 'publish',
            'posts_per_page' => 100,
            'orderby'        => 'date',
            'order'          => 'DESC',
        );

        if ( $post_id > 0 ) {
            $args['p']               = $post_id;
            $args['post_type']       = 'any';
            $args['posts_per_page']  = 1;
        }

        $query = new \WP_Query( $args );

        while ( $query->have_posts() ) {
            $query->the_post();
            $post = get_post();

            $content   = $post->post_content;
            $raw_text  = wp_strip_all_tags( $content );

            $pages[] = array(
                'id'                  => $post->ID,
                'title'               => get_the_title(),
                'title_length'        => mb_strlen( get_the_title() ),
                'url'                 => get_permalink(),
                'slug'                => $post->post_name,
                'slug_length'         => mb_strlen( $post->post_name ),
                'post_type'           => $post->post_type,
                'meta_description'    => $this->get_meta_description( $post->ID ),
                'meta_desc_length'    => mb_strlen( $this->get_meta_description( $post->ID ) ),
                'has_h1'              => $this->has_heading( $content, 'h1' ),
                'h2_count'            => $this->count_headings( $content, 'h2' ),
                'image_count'         => $this->count_images( $content ),
                'images_with_alt'     => $this->count_images_with_alt( $content ),
                'images_without_alt'  => $this->get_images_without_alt( $post->ID, $content ),
                'word_count'          => str_word_count( $raw_text ),
                'internal_links'      => $this->count_internal_links( $content ),
                'external_links'      => $this->count_external_links( $content ),
                'has_focus_keyword'   => ! empty( get_post_meta( $post->ID, '_yoast_wpseo_focuskw', true ) )
                                         || ! empty( get_post_meta( $post->ID, 'rank_math_focus_keyword', true ) ),
            );
        }

        wp_reset_postdata();

        return $pages;
    }

    /**
     * Retrieve the meta description for a post, checking multiple sources.
     */
    private function get_meta_description( $post_id ) {
        // Check our own meta field first.
        $desc = get_post_meta( $post_id, '_ai_seo_meta_desc', true );
        if ( ! empty( $desc ) ) {
            return $desc;
        }

        // Yoast SEO.
        $desc = get_post_meta( $post_id, '_yoast_wpseo_metadesc', true );
        if ( ! empty( $desc ) ) {
            return $desc;
        }

        // Rank Math.
        $desc = get_post_meta( $post_id, 'rank_math_description', true );
        if ( ! empty( $desc ) ) {
            return $desc;
        }

        // SEOPress.
        $desc = get_post_meta( $post_id, '_seopress_titles_desc', true );
        if ( ! empty( $desc ) ) {
            return $desc;
        }

        return '';
    }

    /**
     * Check whether a heading tag exists in the content.
     */
    private function has_heading( $content, $tag ) {
        return (bool) preg_match( '/<' . $tag . '[\s>]/i', $content );
    }

    /**
     * Count occurrences of a heading tag in the content.
     */
    private function count_headings( $content, $tag ) {
        preg_match_all( '/<' . $tag . '[\s>]/i', $content, $matches );
        return count( $matches[0] );
    }

    /**
     * Count total images in the content.
     */
    private function count_images( $content ) {
        preg_match_all( '/<img\s/i', $content, $matches );
        return count( $matches[0] );
    }

    /**
     * Count images that have non-empty alt attributes.
     */
    private function count_images_with_alt( $content ) {
        preg_match_all( '/<img\s[^>]*alt\s*=\s*"[^"]+"/i', $content, $matches );
        return count( $matches[0] );
    }

    /**
     * Get a list of images without alt text, including their attachment IDs.
     */
    private function get_images_without_alt( $post_id, $content ) {
        $images_without_alt = array();

        // Find all img tags.
        preg_match_all( '/<img\s[^>]*>/i', $content, $img_tags );

        foreach ( $img_tags[0] as $img ) {
            // Check if alt is missing or empty.
            if ( ! preg_match( '/alt\s*=\s*"[^"]+"/i', $img ) ) {
                $src = '';
                if ( preg_match( '/src\s*=\s*"([^"]+)"/i', $img, $src_match ) ) {
                    $src = $src_match[1];
                }

                // Try to find the attachment ID from the class attribute.
                $attachment_id = 0;
                if ( preg_match( '/wp-image-(\d+)/i', $img, $id_match ) ) {
                    $attachment_id = (int) $id_match[1];
                } elseif ( ! empty( $src ) ) {
                    $attachment_id = attachment_url_to_postid( $src );
                }

                $images_without_alt[] = array(
                    'src'           => $src,
                    'attachment_id' => $attachment_id,
                );
            }
        }

        return $images_without_alt;
    }

    /**
     * Count internal links in the content.
     */
    private function count_internal_links( $content ) {
        $home = wp_parse_url( home_url(), PHP_URL_HOST );
        preg_match_all( '/<a\s[^>]*href\s*=\s*"([^"]+)"/i', $content, $matches );
        $count = 0;
        foreach ( $matches[1] as $href ) {
            $parsed = wp_parse_url( $href );
            // Internal if same host or relative URL.
            if ( empty( $parsed['host'] ) || $parsed['host'] === $home ) {
                $count++;
            }
        }
        return $count;
    }

    /**
     * Count external links in the content.
     */
    private function count_external_links( $content ) {
        $home = wp_parse_url( home_url(), PHP_URL_HOST );
        preg_match_all( '/<a\s[^>]*href\s*=\s*"([^"]+)"/i', $content, $matches );
        $count = 0;
        foreach ( $matches[1] as $href ) {
            $parsed = wp_parse_url( $href );
            if ( ! empty( $parsed['host'] ) && $parsed['host'] !== $home ) {
                $count++;
            }
        }
        return $count;
    }

    /**
     * Check if a sitemap.xml file is accessible.
     */
    private function check_sitemap() {
        // Check WordPress native sitemap first.
        $response = wp_remote_head( home_url( '/wp-sitemap.xml' ), array( 'timeout' => 5 ) );
        if ( ! is_wp_error( $response ) && 200 === wp_remote_retrieve_response_code( $response ) ) {
            return true;
        }

        // Check standard sitemap.xml.
        $response = wp_remote_head( home_url( '/sitemap.xml' ), array( 'timeout' => 5 ) );
        if ( ! is_wp_error( $response ) && 200 === wp_remote_retrieve_response_code( $response ) ) {
            return true;
        }

        // Check our generated sitemap in uploads.
        $upload_dir = wp_upload_dir();
        $sitemap_path = $upload_dir['basedir'] . '/sitemap.xml';
        return file_exists( $sitemap_path );
    }

    /**
     * Check if robots.txt is configured and accessible.
     */
    private function check_robots() {
        $response = wp_remote_head( home_url( '/robots.txt' ), array( 'timeout' => 5 ) );
        if ( is_wp_error( $response ) ) {
            return false;
        }
        return 200 === wp_remote_retrieve_response_code( $response );
    }

    /**
     * Detect which SEO plugin is active, if any.
     */
    private function detect_seo_plugin() {
        if ( defined( 'WPSEO_VERSION' ) || is_plugin_active( 'wordpress-seo/wp-seo.php' ) || is_plugin_active( 'wordpress-seo-premium/wp-seo-premium.php' ) ) {
            return 'yoast';
        }
        if ( defined( 'RANK_MATH_VERSION' ) || is_plugin_active( 'seo-by-rank-math/rank-math.php' ) ) {
            return 'rank_math';
        }
        if ( defined( 'SEOPRESS_VERSION' ) || is_plugin_active( 'wp-seopress/seopress.php' ) ) {
            return 'seopress';
        }
        return 'none';
    }
}
