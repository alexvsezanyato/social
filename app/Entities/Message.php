<?php

namespace App\Entities;

use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
#[ORM\Table(name: 'chat_message')]
#[ORM\Index(columns: ['sender_id', 'recipient_id', 'id'])]
#[ORM\Index(columns: ['recipient_id', 'sender_id', 'id'])]
class Message
{
    #[ORM\Id, ORM\GeneratedValue, ORM\Column]
    public int $id;

    #[ORM\Column(name: 'created_at')]
    public \DateTimeImmutable $createdAt;

    public function __construct(
        #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)]
        public User $sender,
        #[ORM\ManyToOne, ORM\JoinColumn(nullable: false)]
        public User $recipient,
        #[ORM\Column(length: 2000)]
        public string $text,
    ) {
        $this->createdAt = new \DateTimeImmutable('now', new \DateTimeZone('UTC'));
    }
}
