import IUser from "@/types/user";

export default interface IPostComment {
    id: number;
    postId: number;
    text: string;
    author: IUser;
}