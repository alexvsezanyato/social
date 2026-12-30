<?php

declare(strict_types=1);

use Doctrine\DBAL\Connection;

$container = require __DIR__.'/bootstrap.php';

if ($argc !== 2 || !in_array($argv[1], ['messages', 'news', 'accounts', 'all'], true)) {
    fwrite(STDERR, "Usage: php commands/dev/delete.php messages|news|accounts|all\n");
    exit(1);
}

try {
    $delete = require __DIR__.'/delete-data.php';
    $counts = $delete($container->get(Connection::class), $argv[1]);
    foreach ($counts['deleted'] as $group => $count) {
        printf("Deleted %s: %d\n", $group, $count);
    }
    foreach ($counts['skipped'] as $group => $count) {
        printf("Skipped %s with related data: %d\n", $group, $count);
    }
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage().PHP_EOL);
    exit(1);
}
