<?php

namespace App\Http\Serializers;

use App\Entities\User;

final class UserSerializer
{
    public static function serialize(User $user): array
    {
        return [
            'id' => $user->id,
            'login' => $user->login,
            'age' => $user->age,
            'public' => $user->public,
        ];
    }

    /** @param iterable<User> $users */
    public static function collection(iterable $users): array
    {
        $result = [];
        foreach ($users as $user) {
            $result[] = self::serialize($user);
        }

        return $result;
    }
}
