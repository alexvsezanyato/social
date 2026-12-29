export interface UserSummary {
    id: number;
    login: string;
    age: number;
    public: string;
}

export default interface IUser extends UserSummary {
    city: string;
    occupation: string;
    interests: string;
    bio: string;
}