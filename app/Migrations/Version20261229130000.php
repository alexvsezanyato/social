<?php

declare(strict_types=1);

namespace App\Migrations;

use Doctrine\DBAL\Schema\Schema;
use Doctrine\Migrations\AbstractMigration;

final class Version20261229130000 extends AbstractMigration
{
    public function up(Schema $schema): void
    {
        $this->addSql(<<<'SQL'
            ALTER TABLE "user"
                ADD city VARCHAR(80) DEFAULT '' NOT NULL,
                ADD occupation VARCHAR(100) DEFAULT '' NOT NULL,
                ADD interests VARCHAR(200) DEFAULT '' NOT NULL,
                ADD bio VARCHAR(300) DEFAULT '' NOT NULL
            SQL);
    }

    public function down(Schema $schema): void
    {
        $this->addSql('ALTER TABLE "user" DROP city, DROP occupation, DROP interests, DROP bio');
    }
}
