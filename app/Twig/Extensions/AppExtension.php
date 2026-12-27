<?php

namespace App\Twig\Extensions;

use App\Http\Serializers\UserSerializer;
use App\Services\UserService;
use App\Services\Vite\ViteInterface;
use App\Support\Paths;
use Twig\Extension\AbstractExtension;
use Twig\Extension\GlobalsInterface;

class AppExtension extends AbstractExtension implements GlobalsInterface
{
    public function __construct(
        private UserService $userService,
        private ViteInterface $vite,
        private Paths $paths,
    ) {
    }

    public function getFunctions()
    {
        return [
            new \Twig\TwigFunction('authenticated', [$this->userService, 'isAuthenticated']),
            new \Twig\TwigFunction('stylesheet', fn (string $name) =>
                "/css/$name.css?v=".hash_file('crc32b', $this->paths->public."/css/$name.css")
            ),
            new \Twig\TwigFunction('vite', [$this->vite, 'asset']),
        ];
    }

    public function getGlobals(): array
    {
        $user = $this->userService->getCurrentUser();

        return [
            'globals' => [
                'user' => $user ? UserSerializer::serialize($user) : null,
            ],
        ];
    }
}
