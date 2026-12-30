<?php

declare(strict_types=1);

use App\Seeders\DemoSeeder;
use Doctrine\ORM\EntityManagerInterface;

$container = require __DIR__.'/commands/dev/bootstrap.php';

try {
    $counts = (new DemoSeeder($container->get(EntityManagerInterface::class)))->run($argv[1] ?? 'all');
    printf("Created %d accounts, %d posts, %d messages.\n", $counts['accounts'], $counts['news'], $counts['messages']);
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage().PHP_EOL);
    exit(1);
}
