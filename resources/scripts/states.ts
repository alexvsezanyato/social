import type User from '@/types/user';

const data = document.body.dataset.currentUser;
const user: User | null = data ? JSON.parse(data) : null;

export function currentUser(): User {
    if (!user) {
        throw new Error('This page requires a signed-in user');
    }

    return user;
}
