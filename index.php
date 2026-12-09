<?php

/**
 * XAMPP serves this folder at /newwebjmr/. The Laravel app lives in backend/public.
 * Keep SCRIPT_NAME on this front controller so /newwebjmr/api/* routes as /api/*.
 */
$_SERVER['SCRIPT_NAME'] = '/newwebjmr/index.php';
$_SERVER['SCRIPT_FILENAME'] = __FILE__;

require __DIR__.'/backend/public/index.php';
