import type {UserSummary} from "@/types/user";

export default interface IPostComment {
    id: number;
    postId: number;
    text: string;
    author: UserSummary;
}