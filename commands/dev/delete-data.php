<?php

declare(strict_types=1);

use App\Seeders\DemoRecords;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;

return static function (Connection $db, string $group): array {
    return $db->transactional(static function (Connection $db) use ($group): array {
        DemoRecords::initialize($db);
        $users = DemoRecords::accounts($db);
        $counts = [];
        $skipped = [];

        if ($group === 'messages' || $group === 'all') {
            $counts['messages'] = $db->executeStatement(
                'DELETE FROM chat_message WHERE id IN (SELECT message_id FROM dev_seed_records)
                 AND sender_id IN (?) AND recipient_id IN (?)',
                [array_values($users), array_values($users)],
                [ArrayParameterType::INTEGER, ArrayParameterType::INTEGER],
            );
        }

        if ($group === 'news' || $group === 'all') {
            $total = $db->fetchOne('SELECT COUNT(post_id) FROM dev_seed_records');
            $counts['news'] = $db->executeStatement(
                'DELETE FROM post WHERE id IN (SELECT post_id FROM dev_seed_records)
                 AND author_id IN (?)
                 AND NOT EXISTS (SELECT 1 FROM post_comment WHERE post_id = post.id)
                 AND NOT EXISTS (SELECT 1 FROM picture WHERE pid = post.id)
                 AND NOT EXISTS (SELECT 1 FROM document WHERE pid = post.id)',
                [array_values($users)],
                [ArrayParameterType::INTEGER],
            );
            $skipped['news'] = $total - $counts['news'];
        }

        if ($group === 'accounts' || $group === 'all') {
            $counts['accounts'] = $db->executeStatement(
                'DELETE FROM "user" WHERE id IN (?)
                 AND NOT EXISTS (SELECT 1 FROM post WHERE author_id = "user".id)
                 AND NOT EXISTS (SELECT 1 FROM post_comment WHERE author_id = "user".id)
                 AND NOT EXISTS (SELECT 1 FROM friend WHERE user_id = "user".id OR friend_id = "user".id)
                 AND NOT EXISTS (SELECT 1 FROM chat_message WHERE sender_id = "user".id OR recipient_id = "user".id)',
                [array_values($users)],
                [ArrayParameterType::INTEGER],
            );
            $skipped['accounts'] = count($users) - $counts['accounts'];
        }

        return ['deleted' => $counts, 'skipped' => array_filter($skipped)];
    });
};
