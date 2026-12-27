<?php

namespace Tests;

use App\Services\App;
use App\Services\Vite\ViteDevelopment;
use App\Services\Vite\ViteInterface;
use App\Support\Paths;
use Doctrine\DBAL\Connection;
use Doctrine\DBAL\DriverManager;
use Doctrine\ORM\EntityManagerInterface;
use Doctrine\ORM\Tools\SchemaTool;
use PHPUnit\Framework\TestCase as BaseTestCase;
use Symfony\Component\HttpFoundation\File\UploadedFile;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\Session\Session;
use Symfony\Component\HttpFoundation\Session\SessionInterface;
use Symfony\Component\HttpFoundation\Session\Storage\MockArraySessionStorage;

abstract class TestCase extends BaseTestCase
{
    protected Connection $db;
    protected Session $session;
    protected string $uploads;

    protected function setUp(): void
    {
        parent::setUp();

        if (!defined('BASE_DIR')) {
            define('BASE_DIR', dirname(__DIR__));
        }

        $this->session = new Session(new MockArraySessionStorage());
        $this->uploads = sys_get_temp_dir().'/social-'.bin2hex(random_bytes(8));
        mkdir($this->uploads);
        $this->db = DriverManager::getConnection(['driver' => 'pdo_sqlite', 'memory' => true]);
        $em = $this->app()->container->get(EntityManagerInterface::class);
        (new SchemaTool($em))->createSchema($em->getMetadataFactory()->getAllMetadata());
    }

    protected function tearDown(): void
    {
        foreach (glob($this->uploads.'/*') as $path) {
            if (is_dir($path)) {
                foreach (glob($path.'/*') as $file) {
                    unlink($file);
                }
                rmdir($path);
            } else {
                unlink($path);
            }
        }
        rmdir($this->uploads);
        $this->db->close();
        parent::tearDown();
    }

    private function app(): App
    {
        $app = require BASE_DIR.'/bootstrap/app.php';
        $container = $app->container;
        $container->set(Connection::class, $this->db);
        $container->set(\App\Services\EventPublisherInterface::class, $this->createStub(\App\Services\EventPublisherInterface::class));
        $container->set(SessionInterface::class, $this->session);
        $container->set(ViteInterface::class, new ViteDevelopment('/vite'));
        $paths = get_object_vars($container->get(Paths::class));
        $paths['upload'] = $this->uploads;
        $container->set(Paths::class, new Paths(...$paths));
        return $app;
    }

    protected function send(Request $request): Response
    {
        $app = $this->app();
        $app->container->set(Request::class, $request);
        return $app->handleRequest($request);
    }

    protected function json(string $method, string $path, array $data = []): Response
    {
        return $this->send(Request::create($path, $method, server: [
            'CONTENT_TYPE' => 'application/json',
        ], content: json_encode($data, JSON_THROW_ON_ERROR)));
    }

    protected function register(string $login, int $age = 20): void
    {
        $response = $this->json('POST', '/api/auth/register', [
            'login' => $login,
            'age' => $age,
            'password' => 'test-password',
            'prepeat' => 'test-password',
        ]);
        self::assertSame(204, $response->getStatusCode(), $response->getContent());
    }

    protected function login(string $login): Response
    {
        $response = $this->json('POST', '/api/auth/login', ['login' => $login, 'password' => 'test-password']);
        self::assertSame(204, $response->getStatusCode(), $response->getContent());
        return $response;
    }

    protected function upload(string $name): UploadedFile
    {
        $path = tempnam($this->uploads, 'upload');
        file_put_contents($path, 'Example contents');
        return new UploadedFile($path, $name, test: true);
    }
}
