import { DataDefaultData, DataRelationItem } from '@node-c/core';

import { DataDBUser } from './users.entity.js';

export interface DataDBUsersCreateUserData {
  assignedRoles: DataRelationItem<{ id: number }>[];
  email: string;
  firstName: string;
  initialPassword: string;
  lastName: string;
  phoneNumber?: string;
  plainTextPassword?: string;
}

export type DataDBUsersDataEntityServiceData<User> = DataDefaultData<User> & {
  Create: DataDBUsersCreateUserData;
  Update: DataDBUsersUpdateUserData;
};

export interface DataDBUsersUpdateUserData {
  assignedRoles?: DataRelationItem<{ id: number }>[];
  firstName?: string;
  hasTakenIntro?: boolean;
  lastName?: string;
  plainTextPassword?: string;
  profileImageKey?: string;
  phoneNumber?: string;
}

export type DataDBUserWithPlainTextPassword = DataDBUser & {
  plainTextPassword?: string;
};
