<?php

namespace App\Services;

use App\Entities\User;
use App\Repositories\UserRepository;
use Symfony\Component\HttpFoundation\Cookie;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Session\SessionInterface;

class UserService
{
    private bool $resolved = false;
    private ?User $currentUser = null;

    public function __construct(
        private SessionInterface $session,
        private Request $request,
        private UserRepository $userRepository,
    ) {
    }

    public function signIn(User $user): Cookie
    {
        $this->session->migrate(true);
        $this->session->set('id', $user->id);
        $this->session->set('hash', $this->sessionHash());
        $this->currentUser = $user;
        $this->resolved = true;

        return new Cookie(
            name: 'pid',
            value: $this->cookieValue($user),
            expire: time() + 365 * 86400,
            secure: $this->request->isSecure(),
        );
    }

    public function signOut(): void
    {
        $this->session->invalidate();
        $this->currentUser = null;
        $this->resolved = true;
    }

    public function isAuthenticated(): bool
    {
        return $this->getCurrentUser() !== null;
    }

    public function getId(): ?int
    {
        return $this->getCurrentUser()?->id;
    }

    public function getCurrentUser(): ?User
    {
        if (!$this->resolved) {
            $this->currentUser = $this->resolveUser();
            $this->resolved = true;
        }

        return $this->currentUser;
    }

    private function resolveUser(): ?User
    {
        $id = $this->session->get('id');
        if (is_int($id) && $this->session->get('hash') === $this->sessionHash()) {
            return $this->userRepository->find($id);
        }

        $cookie = $this->request->cookies->get('pid', '');
        if (!preg_match('/^([1-9][0-9]{0,9})-[a-f0-9]{64}$/D', $cookie, $matches)) {
            return null;
        }

        $user = $this->userRepository->find((int) $matches[1]);
        if ($user === null || $user->random === null || $user->random === '') {
            return null;
        }

        return hash_equals($this->cookieValue($user), $cookie) ? $user : null;
    }

    private function sessionHash(): string
    {
        return hash('md5', $this->request->server->get('HTTP_USER_AGENT', 'ua'));
    }

    private function cookieValue(User $user): string
    {
        return $user->id . '-' . hash('sha256', $user->id . $user->random);
    }
}
