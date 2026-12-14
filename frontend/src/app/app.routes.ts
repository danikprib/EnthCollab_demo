import { Routes } from '@angular/router';
import { Profile } from './pages/profile/profile';
import { Home } from './pages/home/home';
import { Login } from './pages/login/login';
import { Signup } from './pages/signup/signup';
import { Project } from './pages/project/project';
import { CreateProject } from './pages/create-project/create-project';
import { Agent } from './pages/agent/agent';
import { Projects } from './pages/projects/projects';
import { Users } from './pages/users/users';
import { User } from './pages/user/user';
import { CreateTicket } from './pages/create-ticket/create-ticket';
import { Ticket } from './pages/ticket/ticket';
import { TicketApplication } from './pages/ticket-application/ticket-application';
import { Chat } from './pages/chat/chat';
import { Chats } from './pages/chats/chats';

export const routes: Routes = [
  {
    path: '',
    component: Home,
    title: 'Home Page',
  },
  {
    path: 'login',
    component: Login,
    title: 'Log In',
  },
  {
    path: 'signup',
    component: Signup,
    title: 'Sign Up',
  },
  {
    path: 'users',
    component: Users,
    title: 'Users',
  },
  {
    path: 'users/:userId',
    component: User,
    title: 'User Page',
  },
  {
    path: 'profile',
    component: Profile,
    title: 'My Profile',
  },
  {
    path: 'projects',
    component: Projects,
    title: 'Projects',
  },
  {
    path: 'project/:projectId',
    component: Project,
    title: 'Project Page',
  },
  {
    path: 'create-project',
    component: CreateProject,
    title: 'Create Project',
  },
  {
    path: 'create-ticket',
    component: CreateTicket,
    title: 'Create Ticket',
  },
  {
    path: 'ticket/:ticketId',
    component: Ticket,
    title: 'Ticket Page',
  },
  {
    path: 'ticket-application',
    component: TicketApplication,
    title: 'Apply for Ticket',
  },
  {
    path: 'agent',
    component: Agent,
    title: 'Agent',
  },
  {
    path: 'chats',
    component: Chats,
    title: 'Chats',
  },
  {
    path: 'chats/:id',
    component: Chat,
    title: 'Chat',
  },
  {
    path: '**',
    redirectTo: '',
  },
];
