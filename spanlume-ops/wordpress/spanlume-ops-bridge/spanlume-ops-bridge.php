<?php
/**
 * Plugin Name:       Spanlume Ops bridge
 * Description:       Lets the Spanlume Ops app (Android + Windows) read Client jobs and Booking requests from spanlume-core, push job status, upload the delivery package into the job's private folder and file the job log. Sign-in with a WordPress Application Password.
 * Version:           1.0.0
 * Requires at least: 6.4
 * Requires PHP:      8.1
 * Author:            Spanlume
 * Text Domain:       spanlume-ops-bridge
 * License:           GPL-2.0-or-later
 */

if (!defined('ABSPATH')) {
	exit;
}

final class Spanlume_Ops_Bridge {
	const VERSION = '1.0.0';
	const NS = 'spanlume-ops/v1';
	const OPT = 'spanlume_ops_bridge';
	const STATUSES = array('scheduled', 'captured', 'processing', 'delivered', 'archived');

	/** Fields the app reads, each mapped to a post-meta key (or post_title / post_content). */
	const FIELDS = array(
		'ref'          => array('Booking reference (SPL-YYYY-NNNN)', array('_sl_ref', 'sl_ref', '_sl_reference', 'sl_reference', 'reference', '_spl_ref', 'ref')),
		'client'       => array('Client name', array('_sl_client_name', 'sl_client_name', '_sl_client', 'sl_client', 'client_name', 'client', '_sl_company', 'sl_company', 'company')),
		'site'         => array('Site name', array('_sl_site', 'sl_site', '_sl_site_name', 'sl_site_name', 'site_name', 'site', 'post_title')),
		'address'      => array('Address', array('_sl_address', 'sl_address', '_sl_site_address', 'sl_site_address', 'address')),
		'municipality' => array('Municipality / town', array('_sl_municipality', 'sl_municipality', '_sl_city', 'sl_city', 'municipality', 'city', 'town')),
		'country'      => array('Country (PT / ES)', array('_sl_country', 'sl_country', 'country')),
		'urban'        => array('Spanish urban job (1/0)', array('_sl_urban', 'sl_urban', 'urban')),
		'service'      => array('Service code (T1…)', array('_sl_service', 'sl_service', '_sl_service_code', 'sl_service_code', 'service_code', 'service')),
		'date'         => array('Job date (YYYY-MM-DD)', array('_sl_date', 'sl_date', '_sl_job_date', 'sl_job_date', '_sl_preferred_date', 'sl_preferred_date', 'job_date', 'date')),
		'time'         => array('Job time (HH:MM)', array('_sl_time', 'sl_time', '_sl_job_time', 'sl_job_time', 'job_time', 'time')),
		'lang'         => array('Report language (pt / es / en)', array('_sl_lang', 'sl_lang', '_sl_language', 'sl_language', 'language', 'lang')),
		'lat'          => array('Latitude', array('_sl_lat', 'sl_lat', 'lat', 'latitude')),
		'lng'          => array('Longitude', array('_sl_lng', 'sl_lng', 'lng', 'lon', 'longitude')),
		'size'         => array('Size (kWp, m², …)', array('_sl_size', 'sl_size', '_sl_quantity', 'sl_quantity', 'size', 'quantity')),
		'notes'        => array('Notes', array('_sl_notes', 'sl_notes', 'notes', 'post_content')),
		'status'       => array('Job status', array('_sl_status', 'sl_status', '_sl_job_status', 'sl_job_status', 'job_status', 'status')),
		'link'         => array('External download link (large files)', array('_sl_external_link', 'sl_external_link', '_sl_download_link', 'sl_download_link', 'external_link', 'download_link')),
	);

	public static function init() {
		add_action('rest_api_init', array(__CLASS__, 'routes'));
		add_filter('rest_allowed_cors_headers', array(__CLASS__, 'cors_headers'));
		add_filter('rest_pre_serve_request', array(__CLASS__, 'cors'), 20, 4);
		add_action('admin_menu', array(__CLASS__, 'menu'));
		add_action('admin_init', array(__CLASS__, 'register_settings'));
		add_filter('plugin_action_links_' . plugin_basename(__FILE__), function ($links) {
			array_unshift($links, '<a href="' . esc_url(admin_url('tools.php?page=spanlume-ops-bridge')) . '">' . esc_html__('Settings', 'spanlume-ops-bridge') . '</a>');
			return $links;
		});
	}

	// ---------------------------------------------------------------- settings

	public static function opts() {
		$o = get_option(self::OPT, array());
		return is_array($o) ? $o : array();
	}

	/** Post types: saved choice, else the first registered type whose slug or label looks right. */
	public static function job_type() {
		$o = self::opts();
		if (!empty($o['job_type']) && post_type_exists($o['job_type'])) {
			return $o['job_type'];
		}
		return self::detect_type(array('client_job', 'client-job', 'sl_job', 'sl_client_job', 'spanlume_job', 'job'), '/client\s*jobs?|trabalhos?/i');
	}

	public static function booking_type() {
		$o = self::opts();
		if (!empty($o['booking_type']) && post_type_exists($o['booking_type'])) {
			return $o['booking_type'];
		}
		return self::detect_type(array('booking_request', 'booking-request', 'sl_booking', 'sl_booking_request', 'spanlume_booking', 'booking'), '/booking|reserva/i');
	}

	private static function detect_type($slugs, $label_re) {
		foreach (get_post_types(array(), 'objects') as $pt) {
			if (in_array($pt->name, $slugs, true)) {
				return $pt->name;
			}
		}
		foreach (get_post_types(array(), 'objects') as $pt) {
			if (preg_match($label_re, $pt->label . ' ' . $pt->name) && !in_array($pt->name, array('post', 'page', 'attachment'), true)) {
				return $pt->name;
			}
		}
		return '';
	}

	/** Meta keys present on recent posts of a type, with a sample value each. */
	public static function meta_keys($type) {
		if (!$type) {
			return array();
		}
		$ids = get_posts(array('post_type' => $type, 'post_status' => 'any', 'numberposts' => 10, 'fields' => 'ids'));
		$keys = array();
		foreach ($ids as $id) {
			foreach (get_post_meta($id) as $k => $v) {
				if (!isset($keys[$k])) {
					$keys[$k] = is_array($v) ? (string) reset($v) : (string) $v;
				}
			}
		}
		ksort($keys);
		return $keys;
	}

	/** The meta key used for a field: saved choice, else the first candidate present on posts of that type. */
	public static function key_for($field, $type) {
		$o = self::opts();
		if (!empty($o['map'][$field])) {
			return $o['map'][$field];
		}
		static $cache = array();
		if (!isset($cache[$type])) {
			$cache[$type] = self::meta_keys($type);
		}
		foreach (self::FIELDS[$field][1] as $cand) {
			if ('post_title' === $cand || 'post_content' === $cand || array_key_exists($cand, $cache[$type])) {
				return $cand;
			}
		}
		return '';
	}

	private static function read($post, $field) {
		$key = self::key_for($field, $post->post_type);
		if ('' === $key) {
			return '';
		}
		if ('post_title' === $key) {
			return get_the_title($post);
		}
		if ('post_content' === $key) {
			return wp_strip_all_tags($post->post_content);
		}
		$v = get_post_meta($post->ID, $key, true);
		return is_scalar($v) ? (string) $v : '';
	}

	/** spanlume-core's private uploads folder (uploads/spanlume-private-<random>/), or the bridge's own. */
	public static function private_dir() {
		$up = wp_upload_dir();
		$o = self::opts();
		if (!empty($o['private_dir']) && is_dir($o['private_dir'])) {
			return untrailingslashit($o['private_dir']);
		}
		$found = glob(trailingslashit($up['basedir']) . 'spanlume-private-*', GLOB_ONLYDIR);
		if (!empty($found)) {
			return untrailingslashit($found[0]);
		}
		$dir = trailingslashit($up['basedir']) . 'spanlume-private-' . wp_generate_password(12, false);
		wp_mkdir_p($dir);
		file_put_contents($dir . '/index.php', "<?php // Silence.\n");
		file_put_contents($dir . '/.htaccess', "Require all denied\nDeny from all\n");
		return $dir;
	}

	// ---------------------------------------------------------------- REST

	public static function routes() {
		$can = array(__CLASS__, 'can');
		register_rest_route(self::NS, '/ping', array('methods' => 'GET', 'callback' => array(__CLASS__, 'ping'), 'permission_callback' => $can));
		register_rest_route(self::NS, '/jobs', array('methods' => 'GET', 'callback' => array(__CLASS__, 'jobs'), 'permission_callback' => $can));
		register_rest_route(self::NS, '/jobs/(?P<id>\d+)/status', array('methods' => 'POST', 'callback' => array(__CLASS__, 'status'), 'permission_callback' => $can));
		register_rest_route(self::NS, '/jobs/(?P<id>\d+)/files', array('methods' => 'POST', 'callback' => array(__CLASS__, 'files'), 'permission_callback' => $can));
		register_rest_route(self::NS, '/jobs/(?P<id>\d+)/links', array('methods' => 'POST', 'callback' => array(__CLASS__, 'links'), 'permission_callback' => $can));
		register_rest_route(self::NS, '/jobs/(?P<id>\d+)/log', array('methods' => 'POST', 'callback' => array(__CLASS__, 'log'), 'permission_callback' => $can));
	}

	public static function can() {
		return current_user_can('edit_others_posts');
	}

	public static function cors_headers($headers) {
		$headers[] = 'Content-Disposition';
		return array_unique($headers);
	}

	/** The app's WebView sends no cookies; header auth only. Answer CORS for this namespace. */
	public static function cors($served, $result, $request, $server) {
		if (0 === strpos($request->get_route(), '/' . self::NS)) {
			$origin = get_http_origin();
			header('Access-Control-Allow-Origin: ' . ($origin ? esc_url_raw($origin) : '*'));
			header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
			header('Access-Control-Allow-Headers: Authorization, Content-Type, Content-Disposition');
			header('Vary: Origin', false);
		}
		return $served;
	}

	public static function ping() {
		$u = wp_get_current_user();
		$max = (int) floor(wp_max_upload_size() / 1048576);
		return array(
			'ok'            => true,
			'version'       => self::VERSION,
			'user'          => $u->user_login,
			'mapping'       => array('job_type' => self::job_type(), 'booking_type' => self::booking_type(), 'status' => self::key_for('status', self::job_type())),
			'upload_max_mb' => $max,
		);
	}

	private static function shape($post, $kind) {
		$status = strtolower(self::read($post, 'status'));
		if (!in_array($status, self::STATUSES, true)) {
			$status = 'scheduled';
		}
		$country = strtoupper(substr(self::read($post, 'country'), 0, 2));
		$lang = strtolower(substr(self::read($post, 'lang'), 0, 2));
		$date = self::read($post, 'date');
		if ($date && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
			$ts = strtotime(str_replace('/', '-', $date));
			$date = $ts ? gmdate('Y-m-d', $ts) : '';
		}
		$lat = self::read($post, 'lat');
		$lng = self::read($post, 'lng');
		$files = get_post_meta($post->ID, '_spl_ops_files', true);
		return array(
			'id'           => $post->ID,
			'type'         => $kind,
			'ref'          => self::read($post, 'ref') ?: sprintf('SPL-%s-%04d', get_the_date('Y', $post), $post->ID),
			'client'       => self::read($post, 'client'),
			'site'         => self::read($post, 'site') ?: get_the_title($post),
			'address'      => self::read($post, 'address'),
			'country'      => 'ES' === $country ? 'ES' : 'PT',
			'urban'        => in_array(strtolower(self::read($post, 'urban')), array('1', 'yes', 'true', 'on', 'sim', 'sí', 'si'), true),
			'municipality' => self::read($post, 'municipality'),
			'service'      => strtoupper(self::read($post, 'service')) ?: 'T1',
			'date'         => $date ?: get_the_date('Y-m-d', $post),
			'time'         => substr(self::read($post, 'time'), 0, 5),
			'status'       => 'booking' === $kind ? 'scheduled' : $status,
			'lang'         => in_array($lang, array('pt', 'es', 'en'), true) ? $lang : ('ES' === $country ? 'es' : 'pt'),
			'lat'          => is_numeric($lat) ? (float) $lat : null,
			'lng'          => is_numeric($lng) ? (float) $lng : null,
			'size'         => self::read($post, 'size'),
			'notes'        => self::read($post, 'notes'),
			'modified'     => get_post_modified_time('c', true, $post),
			'files'        => is_array($files) ? array_values($files) : array(),
		);
	}

	public static function jobs(WP_REST_Request $r) {
		$out = array();
		$after = sanitize_text_field((string) $r->get_param('modified_after'));
		foreach (array('job' => self::job_type(), 'booking' => self::booking_type()) as $kind => $type) {
			if (!$type) {
				continue;
			}
			$q = array('post_type' => $type, 'post_status' => array('publish', 'private', 'draft', 'pending', 'future'), 'numberposts' => 300, 'orderby' => 'modified', 'order' => 'DESC');
			if ($after) {
				$q['date_query'] = array(array('column' => 'post_modified_gmt', 'after' => $after));
			}
			foreach (get_posts($q) as $p) {
				// a booking already turned into a client job is skipped (spanlume-core links them)
				if ('booking' === $kind && get_post_meta($p->ID, '_sl_job_id', true)) {
					continue;
				}
				$out[] = self::shape($p, $kind);
			}
		}
		return rest_ensure_response($out);
	}

	private static function job_or_error($id) {
		$p = get_post((int) $id);
		if (!$p || !in_array($p->post_type, array_filter(array(self::job_type(), self::booking_type())), true)) {
			return new WP_Error('spl_not_found', __('Job not found', 'spanlume-ops-bridge'), array('status' => 404));
		}
		return $p;
	}

	public static function status(WP_REST_Request $r) {
		$p = self::job_or_error($r['id']);
		if (is_wp_error($p)) {
			return $p;
		}
		$s = strtolower(sanitize_key((string) $r->get_param('status')));
		if (!in_array($s, self::STATUSES, true)) {
			return new WP_Error('spl_bad_status', __('Unknown status', 'spanlume-ops-bridge'), array('status' => 400));
		}
		$key = self::key_for('status', $p->post_type);
		if (!$key || 'post_title' === $key || 'post_content' === $key) {
			$key = '_sl_status';
		}
		// keep the stored spelling (lower case or Capitalised) that spanlume-core already uses
		$current = (string) get_post_meta($p->ID, $key, true);
		$value = ($current && ucfirst($current) === $current) ? ucfirst($s) : $s;
		update_post_meta($p->ID, $key, $value);
		if ('delivered' === $s && !get_post_meta($p->ID, '_spl_ops_delivered_at', true)) {
			update_post_meta($p->ID, '_spl_ops_delivered_at', gmdate('c'));
		}
		// fire the save hooks so spanlume-core stamps dates, expiry and the delivery email
		wp_update_post(array('ID' => $p->ID));
		do_action('spanlume_ops_status_changed', $p->ID, $s, $value);
		return array('ok' => true, 'status' => $s);
	}

	public static function files(WP_REST_Request $r) {
		$p = self::job_or_error($r['id']);
		if (is_wp_error($p)) {
			return $p;
		}
		$name = sanitize_file_name((string) $r->get_param('name'));
		$label = sanitize_text_field((string) $r->get_param('label'));
		$body = $r->get_body();
		if (!$name || '' === $body) {
			return new WP_Error('spl_empty', __('No file received', 'spanlume-ops-bridge'), array('status' => 400));
		}
		$ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
		$allowed = array('pdf', 'csv', 'kmz', 'kml', 'gpkg', 'geojson', 'json', 'zip', 'jpg', 'jpeg', 'tif', 'tiff', 'las', 'laz', 'obj', 'dxf', 'docx', 'xlsx', 'mp4');
		if (!in_array($ext, $allowed, true)) {
			return new WP_Error('spl_type', __('File type not allowed', 'spanlume-ops-bridge'), array('status' => 415));
		}
		$dir = self::private_dir() . '/job-' . $p->ID;
		wp_mkdir_p($dir);
		$path = $dir . '/' . $name;
		if (false === file_put_contents($path, $body)) {
			return new WP_Error('spl_write', __('Could not write the file on the server', 'spanlume-ops-bridge'), array('status' => 500));
		}
		$files = get_post_meta($p->ID, '_spl_ops_files', true);
		$files = is_array($files) ? $files : array();
		$files[$name] = array('name' => $name, 'label' => $label, 'size' => strlen($body), 'path' => 'job-' . $p->ID . '/' . $name, 'at' => gmdate('c'));
		update_post_meta($p->ID, '_spl_ops_files', $files);
		do_action('spanlume_ops_file_uploaded', $p->ID, $path, $name, $label);
		return array('ok' => true, 'file' => $name);
	}

	public static function links(WP_REST_Request $r) {
		$p = self::job_or_error($r['id']);
		if (is_wp_error($p)) {
			return $p;
		}
		$url = esc_url_raw((string) $r->get_param('url'));
		$label = sanitize_text_field((string) $r->get_param('label'));
		if (!$url) {
			return new WP_Error('spl_url', __('Missing link', 'spanlume-ops-bridge'), array('status' => 400));
		}
		$links = get_post_meta($p->ID, '_spl_ops_links', true);
		$links = is_array($links) ? $links : array();
		$links[md5($url)] = array('url' => $url, 'label' => $label, 'at' => gmdate('c'));
		update_post_meta($p->ID, '_spl_ops_links', $links);
		$key = self::key_for('link', $p->post_type);
		if ($key && 'post_title' !== $key && 'post_content' !== $key) {
			update_post_meta($p->ID, $key, $url);
		}
		do_action('spanlume_ops_link_added', $p->ID, $url, $label);
		return array('ok' => true);
	}

	public static function log(WP_REST_Request $r) {
		$p = self::job_or_error($r['id']);
		if (is_wp_error($p)) {
			return $p;
		}
		$data = $r->get_json_params();
		if (!is_array($data)) {
			return new WP_Error('spl_json', __('Expected JSON', 'spanlume-ops-bridge'), array('status' => 400));
		}
		$logs = get_post_meta($p->ID, '_spl_ops_log', true);
		$logs = is_array($logs) ? $logs : array();
		$logs[] = map_deep($data, function ($v) {
			return is_string($v) ? sanitize_text_field($v) : $v;
		});
		update_post_meta($p->ID, '_spl_ops_log', array_slice($logs, -20));
		return array('ok' => true);
	}

	// ---------------------------------------------------------------- admin

	public static function menu() {
		add_management_page(__('Spanlume Ops bridge', 'spanlume-ops-bridge'), __('Spanlume Ops bridge', 'spanlume-ops-bridge'), 'manage_options', 'spanlume-ops-bridge', array(__CLASS__, 'page'));
		add_action('add_meta_boxes', function () {
			foreach (array_filter(array(self::job_type(), self::booking_type())) as $t) {
				add_meta_box('spl-ops', __('Spanlume Ops (app)', 'spanlume-ops-bridge'), array(__CLASS__, 'box'), $t, 'side');
			}
		});
	}

	public static function register_settings() {
		register_setting('spanlume_ops_bridge', self::OPT, array(
			'type'              => 'array',
			'sanitize_callback' => function ($in) {
				$out = array();
				$out['job_type'] = sanitize_key($in['job_type'] ?? '');
				$out['booking_type'] = sanitize_key($in['booking_type'] ?? '');
				$out['private_dir'] = sanitize_text_field($in['private_dir'] ?? '');
				$out['map'] = array();
				foreach (array_keys(self::FIELDS) as $f) {
					$k = sanitize_text_field($in['map'][$f] ?? '');
					if ($k) {
						$out['map'][$f] = $k;
					}
				}
				return $out;
			},
		));
	}

	public static function box($post) {
		$files = get_post_meta($post->ID, '_spl_ops_files', true);
		$links = get_post_meta($post->ID, '_spl_ops_links', true);
		$logs = get_post_meta($post->ID, '_spl_ops_log', true);
		echo '<p><strong>' . esc_html__('Files from the app', 'spanlume-ops-bridge') . '</strong></p>';
		if (is_array($files) && $files) {
			echo '<ul>';
			foreach ($files as $f) {
				echo '<li><code>' . esc_html($f['name']) . '</code> · ' . esc_html(size_format($f['size'])) . '</li>';
			}
			echo '</ul>';
		} else {
			echo '<p>—</p>';
		}
		if (is_array($links) && $links) {
			echo '<p><strong>' . esc_html__('Links', 'spanlume-ops-bridge') . '</strong></p><ul>';
			foreach ($links as $l) {
				echo '<li><a href="' . esc_url($l['url']) . '" target="_blank" rel="noopener">' . esc_html($l['label'] ?: $l['url']) . '</a></li>';
			}
			echo '</ul>';
		}
		if (is_array($logs) && $logs) {
			$last = end($logs);
			echo '<p>' . esc_html(sprintf(__('Job log: %1$d flights, %2$d checklists (last sent %3$s)', 'spanlume-ops-bridge'), count($last['flights'] ?? array()), count($last['checklists'] ?? array()), $last['at'] ?? '')) . '</p>';
		}
	}

	public static function page() {
		if (!current_user_can('manage_options')) {
			return;
		}
		$o = self::opts();
		$jt = self::job_type();
		$bt = self::booking_type();
		$types = get_post_types(array('show_ui' => true), 'objects');
		$keys = self::meta_keys($jt);
		?>
		<div class="wrap">
			<h1><?php esc_html_e('Spanlume Ops bridge', 'spanlume-ops-bridge'); ?></h1>
			<p><?php esc_html_e('The Spanlume Ops app signs in with an Application Password (Users → Profile → Application Passwords) and uses these settings to read jobs and bookings, set the status, and upload the delivery package into the job\'s private folder.', 'spanlume-ops-bridge'); ?></p>
			<p><?php echo esc_html(sprintf(__('App address: %s', 'spanlume-ops-bridge'), home_url())); ?> · <code><?php echo esc_html(rest_url(self::NS . '/ping')); ?></code></p>
			<form method="post" action="options.php">
				<?php settings_fields('spanlume_ops_bridge'); ?>
				<table class="form-table" role="presentation">
					<tr><th scope="row"><?php esc_html_e('Client jobs post type', 'spanlume-ops-bridge'); ?></th><td><select name="<?php echo esc_attr(self::OPT); ?>[job_type]"><option value=""><?php echo esc_html(sprintf(__('Auto (%s)', 'spanlume-ops-bridge'), $jt ?: '—')); ?></option><?php foreach ($types as $t) : ?><option value="<?php echo esc_attr($t->name); ?>" <?php selected($o['job_type'] ?? '', $t->name); ?>><?php echo esc_html($t->label . ' (' . $t->name . ')'); ?></option><?php endforeach; ?></select></td></tr>
					<tr><th scope="row"><?php esc_html_e('Booking requests post type', 'spanlume-ops-bridge'); ?></th><td><select name="<?php echo esc_attr(self::OPT); ?>[booking_type]"><option value=""><?php echo esc_html(sprintf(__('Auto (%s)', 'spanlume-ops-bridge'), $bt ?: '—')); ?></option><?php foreach ($types as $t) : ?><option value="<?php echo esc_attr($t->name); ?>" <?php selected($o['booking_type'] ?? '', $t->name); ?>><?php echo esc_html($t->label . ' (' . $t->name . ')'); ?></option><?php endforeach; ?></select></td></tr>
					<tr><th scope="row"><?php esc_html_e('Private files folder', 'spanlume-ops-bridge'); ?></th><td><input class="regular-text code" name="<?php echo esc_attr(self::OPT); ?>[private_dir]" value="<?php echo esc_attr($o['private_dir'] ?? ''); ?>" placeholder="<?php echo esc_attr(self::private_dir()); ?>"><p class="description"><?php esc_html_e('Leave empty to use spanlume-core\'s spanlume-private-… folder. Files go into job-<ID>/.', 'spanlume-ops-bridge'); ?></p></td></tr>
				</table>
				<h2><?php esc_html_e('Field mapping', 'spanlume-ops-bridge'); ?></h2>
				<p><?php esc_html_e('Each field is read from a post-meta key. "Auto" picks the first known key found on your Client jobs; choose another key if a value shows wrong in the app.', 'spanlume-ops-bridge'); ?></p>
				<table class="widefat striped" style="max-width: 900px">
					<thead><tr><th><?php esc_html_e('Field', 'spanlume-ops-bridge'); ?></th><th><?php esc_html_e('Meta key', 'spanlume-ops-bridge'); ?></th></tr></thead>
					<tbody>
					<?php foreach (self::FIELDS as $f => $def) : $auto = self::key_for($f, $jt); ?>
						<tr><td><?php echo esc_html($def[0]); ?></td><td><select name="<?php echo esc_attr(self::OPT); ?>[map][<?php echo esc_attr($f); ?>]"><option value=""><?php echo esc_html(sprintf(__('Auto (%s)', 'spanlume-ops-bridge'), $auto ?: '—')); ?></option><option value="post_title" <?php selected($o['map'][$f] ?? '', 'post_title'); ?>>post_title</option><option value="post_content" <?php selected($o['map'][$f] ?? '', 'post_content'); ?>>post_content</option><?php foreach ($keys as $k => $sample) : ?><option value="<?php echo esc_attr($k); ?>" <?php selected($o['map'][$f] ?? '', $k); ?>><?php echo esc_html($k . ' — ' . wp_html_excerpt($sample, 30, '…')); ?></option><?php endforeach; ?></select></td></tr>
					<?php endforeach; ?>
					</tbody>
				</table>
				<?php submit_button(); ?>
			</form>
		</div>
		<?php
	}
}

Spanlume_Ops_Bridge::init();
