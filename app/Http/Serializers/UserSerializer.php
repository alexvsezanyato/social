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

    public static function profile(User $user): array
    {
        return self::serialize($user) + [
            'city' => $user->city,
            'occupation' => $user->occupation,
            'interests' => $user->interests,
            'bio' => $user->bio,
        ];
    }

    /** @param iterable<User> $users */
    public static function collection(iterable $users): array
    {
        $result = [];
        foreach ($users as $user) {
            $result[] = self::profile($user);
        }

        return $result;
    }
}
