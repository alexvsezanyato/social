<?php

declare(strict_types=1);

use App\Helpers\Env;
use Dotenv\Dotenv;

if (PHP_SAPI !== 'cli') {
    exit(1);
}

define('BASE_DIR', dirname(__DIR__, 2));
require BASE_DIR.'/vendor/autoload.php';
Dotenv::createImmutable(BASE_DIR)->safeLoad();

if (Env::get('ENVIRONMENT') !== 'development') {
    fwrite(STDERR, "Development commands require ENVIRONMENT=development.\n");
    exit(1);
}

return (require BASE_DIR.'/bootstrap/app.php')->container;
