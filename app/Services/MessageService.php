<?php

namespace App\Services;

use App\Entities\Message;
use App\Entities\User;
use Doctrine\ORM\EntityManagerInterface;

final class MessageService
{
    public function __construct(
        private EntityManagerInterface $em,
        private EventPublisherInterface $events,
    ) {
    }

    public function send(User $sender, User $recipient, string $text): Message
    {
        // PostgreSQL delivers NOTIFY only after the insert commits.
        return $this->em->getConnection()->transactional(function () use ($sender, $recipient, $text) {
            $message = new Message($sender, $recipient, $text);
            $this->em->persist($message);
            $this->em->flush();
            $this->events->publish('social_messages', [
                'id' => $message->id,
                'senderId' => $sender->id,
                'recipientId' => $recipient->id,
            ]);
            return $message;
        });
    }

    /** @return list<Message> */
    public function history(User $user, User $peer, ?int $before): array
    {
        $query = $this->em->createQueryBuilder()
            ->select('m')->from(Message::class, 'm')
            ->where('(m.sender = :me AND m.recipient = :peer) OR (m.sender = :peer AND m.recipient = :me)')
            ->setParameter('me', $user)->setParameter('peer', $peer)
            ->orderBy('m.id', 'DESC')->setMaxResults(50);

        if ($before !== null) {
            $query->andWhere('m.id < :before')->setParameter('before', $before);
        }

        return array_reverse($query->getQuery()->getResult());
    }

    /** @return list<Message> */
    public function latest(User $user): array
    {
        $ids = $this->em->getConnection()->fetchFirstColumn(
            'SELECT MAX(id) FROM chat_message WHERE sender_id = ? OR recipient_id = ?
             GROUP BY CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END',
            [$user->id, $user->id, $user->id],
        );

        return $ids ? $this->em->getRepository(Message::class)->findBy(['id' => $ids], ['id' => 'DESC']) : [];
    }
}
