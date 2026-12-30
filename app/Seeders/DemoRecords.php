<?php

declare(strict_types=1);

namespace App\Seeders;

use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;

final class DemoRecords
{
    // Fingerprints of the first templates that were replaced before ID tracking existed.
    // Include the type and demo logins so equal text by a different author never matches.
    private const LEGACY = [
        'c3884ed8683d527c19c089053152289021643845897a9493279d7bf4f04ef860',
        'a0497cbad708de2873eca643693667469cf7d54904200a132bdf765dfb8c5a6f',
        'e07bbfb46b5c282cf87504e49efc46d77272c56dcfa1ea1f8c0da387dabf7296',
        '2d3f5e91848088c615650fc8d4d248a291d16926d7ec18c5be904a606f1ffb0f',
        '7c804d080485b5d63c267d7cc1367986d14579d37eb130ccfbe293eb9d4ab2c8',
        'b0ae35c4aad1c300d9d57abd43983dcc3638715cb26da22f7f0b134d3c9a08b3',
        'c00a2753ec59c59ba64878e3260629665a7892ccd33d43ccbce015547258dc15',
        '890d0888deaf9723fe940abf85c0a10e1af87201630ef0843303dcb2c6487327',
        'fb2e3632c6f8a1d1ced0c21d406ad9098fc3b2aed07bbd59901bb1689b1198fb',
        'cd1061288de95f38d0514473470ebe5ee1ea808764db6aa6efa8194738067f2d',
        '727265697474a56ec3eae127842137b412d9a94799b8623f52b2ecf3d245bb18',
        '1d00dc2e5c441ea2376f734d5ea0ccfb81f311085b7008093dfdd56f928a1393',
        'f17f6ad1ed2685bbd21d921d24bc63e13c4f1a8656d033a8f9f24363a77af069',
        '3de96d7b74d230ec6d52fe6699b9c2e33c123d2a810861f12313c8f91b919d56',
        '6e37d8fc6fe57a5ef134bc096d646b7a6f67c854b16bb9e224b77e8f6e77bc4d',
    ];

    /** @return array<string, int> */
    public static function accounts(Connection $db): array
    {
        return $db->fetchAllKeyValue(
            'SELECT login, id FROM "user" WHERE login IN (?) AND salt LIKE ?',
            [array_keys(DemoSeeder::PROFILES), DemoSeeder::SALT_PREFIX.'%'],
            [ArrayParameterType::STRING],
        );
    }

    // Called only inside the dev command transaction. Import pre-tracking rows once.
    public static function initialize(Connection $db): void
    {
        if ($db->createSchemaManager()->tablesExist(['dev_seed_records'])) {
            return;
        }

        $db->executeStatement('CREATE TABLE dev_seed_records (
            post_id INTEGER UNIQUE REFERENCES post(id) ON DELETE CASCADE,
            message_id INTEGER UNIQUE REFERENCES chat_message(id) ON DELETE CASCADE,
            CHECK ((post_id IS NULL) <> (message_id IS NULL))
        )');

        $users = self::accounts($db);
        if (!$users) {
            return;
        }

        $known = array_fill_keys(self::LEGACY, true);
        foreach (DemoSeeder::POSTS as [$login, $text]) {
            $known[hash('sha256', "post:$login:$text")] = true;
        }
        foreach (DemoSeeder::INBOX as $login => $texts) {
            foreach ($texts as $text) {
                $known[hash('sha256', "message:$login:".DemoSeeder::RECIPIENT.":$text")] = true;
            }
        }

        $logins = array_flip($users);
        $posts = $db->fetchAllAssociative(
            'SELECT id, author_id, text FROM post WHERE author_id IN (?) ORDER BY id',
            [array_values($users)], [ArrayParameterType::INTEGER],
        );
        foreach ($posts as $post) {
            $login = $logins[$post['author_id']];
            $key = hash('sha256', "post:$login:".$post['text']);
            if (isset($known[$key])) {
                $db->insert('dev_seed_records', ['post_id' => $post['id']]);
                unset($known[$key]);
            }
        }

        $recipient = DemoSeeder::RECIPIENT;
        if (!isset($users[$recipient])) {
            return;
        }
        $messages = $db->fetchAllAssociative(
            'SELECT id, sender_id, text FROM chat_message WHERE sender_id IN (?) AND recipient_id = ? ORDER BY id',
            [array_values($users), $users[$recipient]], [ArrayParameterType::INTEGER],
        );
        foreach ($messages as $message) {
            $login = $logins[$message['sender_id']];
            $key = hash('sha256', "message:$login:$recipient:".$message['text']);
            if (isset($known[$key])) {
                $db->insert('dev_seed_records', ['message_id' => $message['id']]);
                unset($known[$key]);
            }
        }
    }
}
