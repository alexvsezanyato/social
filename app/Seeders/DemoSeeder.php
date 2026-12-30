<?php

declare(strict_types=1);

namespace App\Seeders;

use App\Entities\Message;
use App\Entities\Post;
use App\Entities\User;
use DateTime;
use DateTimeImmutable;
use DateTimeZone;
use Doctrine\ORM\EntityManagerInterface;
use InvalidArgumentException;
use RuntimeException;

final class DemoSeeder
{
    public const RECIPIENT = 'demo_alex';
    public const PASSWORD = 'demo-social';

    public const SALT_PREFIX = 'demo:';

    public const PROFILES = [
        self::RECIPIENT => ['Алексей Орлов', 29, 'Разработчик', 'Велосипед, фотография, кино', 'По выходным катаюсь на велосипеде и снимаю на плёнку.'],
        'demo_mira' => ['Мира Ли', 27, 'Фотограф', 'Фотография, архитектура', 'Снимаю на плёнку. Люблю чёрно-белые портреты и утренний свет.'],
        'demo_ivan' => ['Иван Петров', 34, 'Инженер', 'Велосипед, походы', 'Чиню велосипеды и собираю снаряжение для походов.'],
        'demo_anna' => ['Анна Волкова', 25, 'Иллюстратор', 'Книги, графика', 'Рисую обложки и веду книжный клуб.'],
        'demo_max' => ['Максим Климов', 31, 'Звукорежиссёр', 'Кино, музыка', 'Записываю звуковые эффекты для короткометражек.'],
        'demo_lena' => ['Лена Ким', 28, 'Биолог', 'Походы, фотография', 'Наблюдаю за птицами и учусь рисовать с натуры.'],
        'demo_pavel' => ['Павел Соколов', 36, 'Бариста', 'Кофе, музыка', 'По утрам варю кофе, по вечерам играю на басу.'],
        'demo_olga' => ['Ольга', 23, 'Студентка', 'Кино, книги, бег', 'Организую открытые кинопоказы по субботам.'],
    ];

    public const POSTS = [
        [self::RECIPIENT, 'Хочу брать камеру на велопрогулки. Как вы защищаете технику от тряски?'],
        ['demo_mira', 'Проявила первую за зиму плёнку. На трёх кадрах подряд один и тот же кот в разных окнах.'],
        ['demo_ivan', 'Поменял цепь на велосипеде. Наконец выяснил, что скрипела всё это время педаль.'],
        ['demo_anna', 'В книжном клубе пробуем новый формат. Каждый приносит один рассказ, а автора угадываем после чтения.'],
        ['demo_max', 'Записал щелчки старого фотоаппарата и собрал из них барабанную партию.'],
        ['demo_lena', 'Сегодня утром удалось снять сразу трёх снегирей в одном кадре.'],
        ['demo_pavel', 'Попробовал заварить один сорт кофе тремя способами. Не ожидал, что помол так сильно меняет вкус.'],
        ['demo_olga', "В субботу смотрим дебютные короткометражки.\n\nНачинаем в 18:00. После показа останемся на обсуждение."],
        [self::RECIPIENT, 'Спасибо за совет насчёт фотосумки! Камера пережила первую поездку без единой царапины.'],
        ['demo_anna', 'Нарисовала обложку для сборника рассказов. На корешке спрятала маленькую подсказку к финалу.'],
        ['demo_lena', 'За выходные заполнила целый блокнот зарисовками птиц. В следующий раз возьму акварель.'],
        ['demo_ivan', 'В воскресенье покажу, как настроить тормоза и заменить камеру. Инструменты есть.'],
        ['demo_max', 'Закончили монтаж немого фильма. Для каждого героя придумали свой музыкальный мотив.'],
        ['demo_pavel', 'Затеяли обмен книгами. Первые две уже нашли новых читателей.'],
        ['demo_mira', 'Собираю серию фотографий резных узоров. Пока выбираю между цветом и чёрно-белой плёнкой.'],
        ['demo_olga', 'Следующий показ выбираем вместе. Что интереснее — документальное кино или анимация?'],
    ];

    public const INBOX = [
        'demo_mira' => ['Привет! Нашла фотографии с нашей прогулки.', 'Тебе отправить оригиналы или уменьшенные для сайта?'],
        'demo_ivan' => ['В субботу собираемся покататься на велосипедах.', 'Стартуем в десять. Присоединишься?'],
        'demo_anna' => ['Спасибо за рекомендацию книги!', 'Дочитала вчера. Теперь хочу обсудить концовку.'],
        'demo_max' => ['Собрал первую версию звуковой дорожки.', 'Если будет минутка, послушай в наушниках.'],
        'demo_lena' => ['Собираю список вещей для похода.', 'У тебя остался тот компактный штатив?'],
        'demo_pavel' => ['Заказал кофе с нотами вишни и шоколада.', 'Попробуем вместе завтра утром? ☕'],
        'demo_olga' => ['Привет! На показ осталось два места.', "Я могу одно отложить для тебя.\nДай знать до вечера."],
    ];

    public function __construct(private EntityManagerInterface $em)
    {
    }

    /** @return array{accounts: int, news: int, messages: int} */
    public function run(string $group = 'all'): array
    {
        if (!in_array($group, ['all', 'accounts', 'news', 'messages'], true)) {
            throw new InvalidArgumentException('Usage: composer seed [all|accounts|news|messages]');
        }

        return $this->em->wrapInTransaction(function () use ($group) {
            $db = $this->em->getConnection();
            DemoRecords::initialize($db);
            $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
            $users = $this->accounts();
            $created = count(array_filter($users, fn (User $user) => $user->id === null));
            $this->em->flush();

            $posts = in_array($group, ['all', 'news'], true) ? $this->news($users, $now) : [];
            $messages = in_array($group, ['all', 'messages'], true) ? $this->messages($users, $now) : [];
            $this->em->flush();
            foreach ($posts as $post) {
                $db->insert('dev_seed_records', ['post_id' => $post->id]);
            }
            foreach ($messages as $message) {
                $db->insert('dev_seed_records', ['message_id' => $message->id]);
            }

            return ['accounts' => $created, 'news' => count($posts), 'messages' => count($messages)];
        });
    }

    /** @return array<string, User> */
    private function accounts(): array
    {
        $users = [];
        $repository = $this->em->getRepository(User::class);
        foreach ($repository->findBy(['login' => array_keys(self::PROFILES)]) as $user) {
            if (isset($users[$user->login]) || !str_starts_with($user->salt, self::SALT_PREFIX)) {
                throw new RuntimeException("Login {$user->login} is already in use. No changes made.");
            }
            $users[$user->login] = $user;
        }

        foreach (self::PROFILES as $login => $profile) {
            if (isset($users[$login])) {
                continue;
            }
            $user = new User();
            $user->login = $login;
            [$user->public, $user->age, $user->occupation, $user->interests, $user->bio] = $profile;
            // A colon cannot occur in the base64 salt generated by regular registration.
            $user->salt = self::SALT_PREFIX.base64_encode(random_bytes(20));
            $user->hash = hash('sha512', self::PASSWORD.$user->salt);
            $user->random = bin2hex(random_bytes(32));
            $this->em->persist($user);
            $users[$login] = $user;
        }

        return $users;
    }

    /**
     * @param array<string, User> $users
     * @return list<Post>
     */
    private function news(array $users, DateTimeImmutable $now): array
    {
        $posts = $this->em->getRepository(Post::class);
        $created = [];
        foreach (self::POSTS as $index => [$login, $text]) {
            $author = $users[$login];
            if ($posts->count(compact('author', 'text'))) {
                continue;
            }
            $post = new Post();
            $post->author = $author;
            $post->text = $text;
            $hours = (count(self::POSTS) - $index) * 3;
            $post->createdAt = DateTime::createFromImmutable($now->modify("-$hours hours"));
            $this->em->persist($post);
            $created[] = $post;
        }

        return $created;
    }

    /**
     * @param array<string, User> $users
     * @return list<Message>
     */
    private function messages(array $users, DateTimeImmutable $now): array
    {
        $messages = $this->em->getRepository(Message::class);
        $recipient = $users[self::RECIPIENT];
        $created = [];
        $minutes = count(self::INBOX) * 60;
        foreach (self::INBOX as $login => $texts) {
            $sender = $users[$login];
            foreach ($texts as $text) {
                $minutes -= 30;
                if ($messages->count(compact('sender', 'recipient', 'text'))) {
                    continue;
                }
                $message = new Message($sender, $recipient, $text);
                $message->createdAt = $now->modify("-$minutes minutes");
                $this->em->persist($message);
                $created[] = $message;
            }
        }

        return $created;
    }
}
