<?php
/**
 * SEO Fixer — applies fixes to WordPress posts, pages, and site settings.
 */

namespace AISEOOptimizer;

if ( ! defined( 'ABSPATH' ) ) {
    exit;
}

class Fixer {

    /**
     * Save the original value before applying a fix so it can be reversed later.
     *
     * @param string $key   A unique key for this backup entry.
     * @param mixed  $value The original value to save.
     */
    private function backup_original( $key, $value ) {
        $backups = get_option( 'ai_seo_backups', array() );
        // Only save if not already backed up (preserve the earliest original).
        if ( ! isset( $backups[ $key ] ) ) {
            $backups[ $key ] = array(
                'value'     => $value,
                'timestamp' => current_time( 'mysql' ),
            );
            update_option( 'ai_seo_backups', $backups );
        }
    }

    /**
     * Reverse all changes made by the plugin, restoring original values.
     *
     * @return array { success: bool, count: int, message: string }
     */
    public function reverse_all() {
        $backups = get_option( 'ai_seo_backups', array() );
        $count   = 0;

        // Step 1: Restore from saved backups.
        foreach ( $backups as $key => $entry ) {
            $value = $entry['value'];
            $parts = explode( ':', $key, 3 );
            $type  = $parts[0];

            switch ( $type ) {
                case 'meta_desc':
                    $post_id = absint( $parts[1] );
                    wp_update_post( array( 'ID' => $post_id, 'post_excerpt' => $value ) );
                    delete_post_meta( $post_id, '_ai_seo_meta_desc' );
                    if ( defined( 'WPSEO_VERSION' ) ) {
                        update_post_meta( $post_id, '_yoast_wpseo_metadesc', $value );
                    }
                    if ( defined( 'RANK_MATH_VERSION' ) ) {
                        update_post_meta( $post_id, 'rank_math_description', $value );
                    }
                    $count++;
                    break;

                case 'seo_title':
                    $post_id = absint( $parts[1] );
                    wp_update_post( array( 'ID' => $post_id, 'post_title' => $value ) );
                    delete_post_meta( $post_id, '_ai_seo_title' );
                    if ( defined( 'WPSEO_VERSION' ) ) {
                        update_post_meta( $post_id, '_yoast_wpseo_title', $value );
                    }
                    if ( defined( 'RANK_MATH_VERSION' ) ) {
                        update_post_meta( $post_id, 'rank_math_title', $value );
                    }
                    $count++;
                    break;

                case 'alt_text':
                    $attachment_id = absint( $parts[1] );
                    update_post_meta( $attachment_id, '_wp_attachment_image_alt', $value );
                    $count++;
                    break;

                case 'permalink':
                    global $wp_rewrite;
                    update_option( 'permalink_structure', $value );
                    if ( isset( $wp_rewrite ) ) {
                        $wp_rewrite->set_permalink_structure( $value );
                        $wp_rewrite->flush_rules();
                    }
                    $count++;
                    break;

                case 'tagline':
                    update_option( 'blogdescription', $value );
                    $count++;
                    break;

                case 'h1_heading':
                    $post_id = absint( $parts[1] );
                    wp_update_post( array( 'ID' => $post_id, 'post_content' => $value ) );
                    $count++;
                    break;

                case 'robots_txt':
                    $robots_path = ABSPATH . 'robots.txt';
                    if ( $value === '' ) {
                        @unlink( $robots_path );
                    } else {
                        file_put_contents( $robots_path, $value );
                    }
                    $count++;
                    break;
            }
        }

        // Step 2: If no backups existed, clean up any AI SEO meta data from posts.
        if ( empty( $backups ) ) {
            global $wpdb;

            // Find all posts with AI SEO meta and use revisions to restore originals.
            $meta_posts = $wpdb->get_col(
                "SELECT DISTINCT post_id FROM {$wpdb->postmeta} WHERE meta_key IN ('_ai_seo_meta_desc', '_ai_seo_title')"
            );

            foreach ( $meta_posts as $post_id ) {
                $post_id = absint( $post_id );

                // Try to restore from the latest revision before AI SEO changes.
                $revisions = wp_get_post_revisions( $post_id, array( 'posts_per_page' => 1, 'orderby' => 'date', 'order' => 'DESC' ) );
                if ( ! empty( $revisions ) ) {
                    $revision = array_shift( $revisions );
                    wp_update_post( array(
                        'ID'           => $post_id,
                        'post_title'   => $revision->post_title,
                        'post_excerpt' => $revision->post_excerpt,
                        'post_content' => $revision->post_content,
                    ) );
                }

                delete_post_meta( $post_id, '_ai_seo_meta_desc' );
                delete_post_meta( $post_id, '_ai_seo_title' );
                $count++;
            }
        }

        // Clear all backups after reversing.
        delete_option( 'ai_seo_backups' );

        if ( $count === 0 ) {
            return array( 'success' => false, 'count' => 0, 'message' => 'No changes to reverse.' );
        }

        return array( 'success' => true, 'count' => $count, 'message' => 'Reversed ' . $count . ' change(s).' );
    }

    /**
     * Fix the meta description for a given post.
     *
     * Saves to our own meta key and syncs with Yoast/Rank Math if active.
     *
     * @param int    $post_id     The post ID to update.
     * @param string $description The new meta description.
     * @return bool True on success.
     */
    public function fix_meta_description( $post_id, $description ) {
        if ( ! $post_id || empty( $description ) ) {
            return false;
        }

        $description = sanitize_text_field( $description );

        // Backup original values before fixing.
        $post = get_post( $post_id );
        if ( $post ) {
            $this->backup_original( 'meta_desc:' . $post_id, $post->post_excerpt );
        }

        // Update the post excerpt so the description is visible in WordPress.
        wp_update_post( array(
            'ID'           => $post_id,
            'post_excerpt' => $description,
        ) );

        // Always save to our own meta key.
        update_post_meta( $post_id, '_ai_seo_meta_desc', $description );

        // Sync with Yoast SEO if active.
        if ( defined( 'WPSEO_VERSION' ) ) {
            update_post_meta( $post_id, '_yoast_wpseo_metadesc', $description );
        }

        // Sync with Rank Math if active.
        if ( defined( 'RANK_MATH_VERSION' ) ) {
            update_post_meta( $post_id, 'rank_math_description', $description );
        }

        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( sprintf( '[AI SEO] Updated meta description for post %d', $post_id ) );
        }

        return true;
    }

    /**
     * Fix the SEO title for a given post.
     *
     * Saves to our own meta key and syncs with Yoast/Rank Math if active.
     *
     * @param int    $post_id The post ID to update.
     * @param string $title   The new SEO title.
     * @return bool True on success.
     */
    public function fix_seo_title( $post_id, $title ) {
        if ( ! $post_id || empty( $title ) ) {
            return false;
        }

        $title = sanitize_text_field( $title );

        // Backup original values before fixing.
        $post = get_post( $post_id );
        if ( $post ) {
            $this->backup_original( 'seo_title:' . $post_id, $post->post_title );
        }

        // Update the actual WordPress post title so the change is visible everywhere.
        wp_update_post( array(
            'ID'         => $post_id,
            'post_title' => $title,
        ) );

        // Always save to our own meta key.
        update_post_meta( $post_id, '_ai_seo_title', $title );

        // Sync with Yoast SEO if active.
        if ( defined( 'WPSEO_VERSION' ) ) {
            update_post_meta( $post_id, '_yoast_wpseo_title', $title );
        }

        // Sync with Rank Math if active.
        if ( defined( 'RANK_MATH_VERSION' ) ) {
            update_post_meta( $post_id, 'rank_math_title', $title );
        }

        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( sprintf( '[AI SEO] Updated SEO title for post %d', $post_id ) );
        }

        return true;
    }

    /**
     * Fix the alt text for an image attachment.
     *
     * @param int    $attachment_id The attachment post ID.
     * @param string $alt_text      The new alt text.
     * @return bool True on success.
     */
    public function fix_image_alt( $attachment_id, $alt_text ) {
        if ( ! $attachment_id || empty( $alt_text ) ) {
            return false;
        }

        $alt_text = sanitize_text_field( $alt_text );

        // Backup original alt text before fixing.
        $original_alt = get_post_meta( $attachment_id, '_wp_attachment_image_alt', true );
        $this->backup_original( 'alt_text:' . $attachment_id, $original_alt ?: '' );

        update_post_meta( $attachment_id, '_wp_attachment_image_alt', $alt_text );

        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( sprintf( '[AI SEO] Updated alt text for attachment %d', $attachment_id ) );
        }

        return true;
    }

    /**
     * Fix the permalink structure to use SEO-friendly post names.
     *
     * @return bool True on success.
     */
    public function fix_permalink_structure() {
        global $wp_rewrite;

        // Backup original permalink structure before fixing.
        $this->backup_original( 'permalink:0', get_option( 'permalink_structure', '' ) );

        update_option( 'permalink_structure', '/%postname%/' );

        if ( isset( $wp_rewrite ) ) {
            $wp_rewrite->set_permalink_structure( '/%postname%/' );
            $wp_rewrite->flush_rules();
        }

        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( '[AI SEO] Updated permalink structure to /%postname%/' );
        }

        return true;
    }

    /**
     * Fix the website tagline.
     *
     * @param string $tagline The new tagline.
     * @return bool True on success.
     */
    public function fix_tagline( $tagline ) {
        if ( empty( $tagline ) ) {
            return false;
        }

        $tagline = sanitize_text_field( $tagline );

        // Backup original tagline before fixing.
        $this->backup_original( 'tagline:0', get_option( 'blogdescription', '' ) );

        update_option( 'blogdescription', $tagline );

        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( '[AI SEO] Updated site tagline to: ' . $tagline );
        }

        return true;
    }

    /**
     * Fix a missing H1 heading by prepending one to the post content.
     *
     * @param int    $post_id The post ID.
     * @param string $h1_text The H1 heading text.
     * @return bool True on success.
     */
    public function fix_missing_h1( $post_id, $h1_text ) {
        if ( ! $post_id || empty( $h1_text ) ) {
            return false;
        }

        $h1_text = sanitize_text_field( $h1_text );
        $post    = get_post( $post_id );

        if ( ! $post ) {
            return false;
        }

        // Backup original content before fixing.
        $this->backup_original( 'h1_heading:' . $post_id, $post->post_content );

        $h1_block   = '<!-- wp:heading {"level":1} -->' . "\n"
                     . '<h1 class="wp-block-heading">' . esc_html( $h1_text ) . '</h1>' . "\n"
                     . '<!-- /wp:heading -->' . "\n\n";
        $new_content = $h1_block . $post->post_content;

        wp_update_post( array(
            'ID'           => $post_id,
            'post_content' => $new_content,
        ) );

        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( sprintf( '[AI SEO] Added H1 heading to post %d', $post_id ) );
        }

        return true;
    }

    /**
     * Generate and write a robots.txt file.
     *
     * @return bool True on success.
     */
    public function fix_robots_txt() {
        $site_url = home_url( '/' );

        $robots  = "User-agent: *\n";
        $robots .= "Allow: /\n";
        $robots .= "Disallow: /wp-admin/\n";
        $robots .= "Allow: /wp-admin/admin-ajax.php\n\n";
        $robots .= "Sitemap: {$site_url}wp-sitemap.xml\n";

        // Check for our generated sitemap too.
        $upload_dir = wp_upload_dir();
        $sitemap_path = $upload_dir['basedir'] . '/sitemap.xml';
        if ( file_exists( $sitemap_path ) ) {
            $robots .= "Sitemap: " . $upload_dir['baseurl'] . "/sitemap.xml\n";
        }

        $robots_path = ABSPATH . 'robots.txt';

        // Backup original robots.txt before fixing (empty string if it didn't exist).
        $original = file_exists( $robots_path ) ? file_get_contents( $robots_path ) : '';
        $this->backup_original( 'robots_txt:0', $original );

        $written = file_put_contents( $robots_path, $robots );

        if ( defined( 'WP_DEBUG' ) && WP_DEBUG ) {
            error_log( '[AI SEO] Generated robots.txt at ' . $robots_path );
        }

        return $written !== false;
    }

    /**
     * Apply all auto-fixable issues in bulk.
     *
     * @param array $issues Array of issue objects with fix_type, page_id, fix_value, etc.
     * @return array Results for each issue: { issue_id, success, message }.
     */
    public function fix_all( $issues ) {
        $results = array();

        foreach ( $issues as $issue ) {
            if ( empty( $issue['auto_fixable'] ) ) {
                continue;
            }

            $fix_type  = isset( $issue['fix_type'] ) ? sanitize_text_field( $issue['fix_type'] ) : '';
            $fix_value = isset( $issue['fix_value'] ) ? $issue['fix_value'] : '';
            $page_id   = isset( $issue['page_id'] ) ? absint( $issue['page_id'] ) : 0;
            $issue_id  = isset( $issue['id'] ) ? sanitize_text_field( $issue['id'] ) : '';

            switch ( $fix_type ) {
                case 'meta_description':
                    if ( ! empty( $fix_value ) && $page_id ) {
                        $success   = $this->fix_meta_description( $page_id, $fix_value );
                        $results[] = array(
                            'issue_id' => $issue_id,
                            'success'  => $success,
                            'message'  => $success ? 'Meta description updated.' : 'Failed to update meta description.',
                        );
                    } else {
                        $results[] = array(
                            'issue_id' => $issue_id,
                            'success'  => false,
                            'message'  => 'Missing fix value or page ID for meta description.',
                        );
                    }
                    break;

                case 'seo_title':
                    if ( ! empty( $fix_value ) && $page_id ) {
                        $success   = $this->fix_seo_title( $page_id, $fix_value );
                        $results[] = array(
                            'issue_id' => $issue_id,
                            'success'  => $success,
                            'message'  => $success ? 'SEO title updated.' : 'Failed to update SEO title.',
                        );
                    } else {
                        $results[] = array(
                            'issue_id' => $issue_id,
                            'success'  => false,
                            'message'  => 'Missing fix value or page ID for SEO title.',
                        );
                    }
                    break;

                case 'alt_text':
                    $attachment_id = isset( $issue['attachment_id'] ) ? absint( $issue['attachment_id'] ) : 0;
                    if ( ! empty( $fix_value ) && $attachment_id ) {
                        $success   = $this->fix_image_alt( $attachment_id, $fix_value );
                        $results[] = array(
                            'issue_id' => $issue_id,
                            'success'  => $success,
                            'message'  => $success ? 'Alt text updated.' : 'Failed to update alt text.',
                        );
                    } else {
                        $results[] = array(
                            'issue_id' => $issue_id,
                            'success'  => false,
                            'message'  => 'Missing fix value or attachment ID for alt text.',
                        );
                    }
                    break;

                default:
                    $results[] = array(
                        'issue_id' => $issue_id,
                        'success'  => false,
                        'message'  => 'Unsupported fix type or requires manual intervention.',
                    );
                    break;
            }
        }

        return $results;
    }

    /**
     * Output meta tags in wp_head if no SEO plugin handles it.
     *
     * Hooked into wp_head to provide meta description and SEO title
     * when no other SEO plugin is active and the post has stored values.
     */
    public function add_meta_description_output() {
        // Don't output if another SEO plugin is handling meta tags.
        if ( defined( 'WPSEO_VERSION' ) || defined( 'RANK_MATH_VERSION' ) || defined( 'SEOPRESS_VERSION' ) ) {
            return;
        }

        if ( ! is_singular() ) {
            return;
        }

        $post_id = get_the_ID();
        if ( ! $post_id ) {
            return;
        }

        // Output meta description if set.
        $description = get_post_meta( $post_id, '_ai_seo_meta_desc', true );
        if ( ! empty( $description ) ) {
            printf(
                '<meta name="description" content="%s" />' . "\n",
                esc_attr( $description )
            );
        }

        // Override document title if SEO title is set.
        $seo_title = get_post_meta( $post_id, '_ai_seo_title', true );
        if ( ! empty( $seo_title ) ) {
            add_filter( 'document_title_parts', function ( $title_parts ) use ( $seo_title ) {
                $title_parts['title'] = esc_html( $seo_title );
                return $title_parts;
            } );
        }
    }
}
