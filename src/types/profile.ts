export type AuthUser = {
  id: string;
  email: string;
};

export type UserProfile = {
  id: string;
  userId: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
};
