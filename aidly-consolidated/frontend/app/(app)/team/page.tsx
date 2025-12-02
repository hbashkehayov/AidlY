'use client';

import { useState, useCallback } from 'react';
import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { format } from 'date-fns';
import { useAuth } from '@/lib/auth';
import {
  Users,
  Search,
  Shield,
  User as UserIcon,
  Ticket,
  CheckCircle,
  Clock,
  Calendar,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { toast } from 'sonner';

const roleConfig = {
  admin: { label: 'Administrator', color: 'destructive', icon: Shield },
  agent: { label: 'Agent', color: 'default', icon: UserIcon },
};

export default function TeamPage() {
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState<any>(null);

  // Check if current user is admin
  const isAdmin = user?.role === 'admin';

  // Fetch all users with automatic refresh
  const { data: usersData, isLoading } = useQuery({
    queryKey: ['users', roleFilter],
    queryFn: async () => {
      const params: any = {};
      if (roleFilter !== 'all') {
        params.role = roleFilter;
      }
      const response = await api.users.list(params);
      return response.data;
    },
    // Automatic refresh settings
    refetchOnWindowFocus: true,  // Refetch when user returns to window
    refetchOnMount: true,         // Refetch when component mounts
    refetchOnReconnect: true,     // Refetch when internet reconnects
    staleTime: 10000,             // Consider data stale after 10 seconds
  });

  // Extract users first (before hooks)
  const users = usersData?.data || usersData || [];

  // Fetch ticket stats for ALL users with a single API call (MUCH faster!)
  const { data: userStatsData, isLoading: isStatsLoading } = useQuery({
    queryKey: ['user-ticket-stats'],
    queryFn: async () => {
      if (!isAdmin) return {};
      const response = await api.tickets.getUserTicketStats();
      return response.data?.data || {};
    },
    enabled: isAdmin && users.length > 0,
    staleTime: 30000, // Cache for 30 seconds
    refetchOnWindowFocus: true,  // Refetch when user returns to window
    refetchOnMount: true,         // Refetch when component mounts
  });

  const getRoleBadge = (role: string) => {
    const config = roleConfig[role as keyof typeof roleConfig] || roleConfig.agent;
    const Icon = config.icon;
    return (
      <Badge variant={`role-${role}` as any} className="gap-1">
        <Icon className="h-3 w-3" />
        {config.label}
      </Badge>
    );
  };

  const calculateUserStats = (userId: string) => {
    if (!userStatsData || !userStatsData[userId]) {
      return { total: 0, open: 0, closed: 0 };
    }
    return userStatsData[userId];
  };

  // Filter users based on search query
  const filteredUsers = users.filter((user: any) => {
    const matchesSearch = !searchQuery ||
      user.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      user.email?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  const getInitials = (name: string) => {
    return name
      ? name.split(' ').map((n: string) => n[0]).join('').toUpperCase()
      : 'U';
  };

  // Delete mutation with optimistic updates
  const deleteMutation = useMutation({
    mutationFn: (userId: string) => api.users.delete(userId),
    // Optimistic update: Remove user from UI immediately
    onMutate: async (userId) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: ['users'] });
      await queryClient.cancelQueries({ queryKey: ['user-ticket-stats'] });

      // Snapshot previous values
      const previousUsers = queryClient.getQueryData(['users', roleFilter]);
      const previousStats = queryClient.getQueryData(['user-ticket-stats']);

      // Optimistically remove the user
      queryClient.setQueryData(['users', roleFilter], (old: any) => {
        if (!old) return old;
        const users = old.data || old;
        if (!Array.isArray(users)) return old;

        const filteredUsers = users.filter((u: any) => u.id !== userId);
        return old.data ? { ...old, data: filteredUsers } : filteredUsers;
      });

      // Return snapshot for rollback
      return { previousUsers, previousStats, userId };
    },
    onSuccess: (_data, _variables, context) => {
      toast.success('Team member deleted successfully');
      setDeleteDialogOpen(false);
      setUserToDelete(null);
    },
    onError: (error: any, _variables, context) => {
      // Rollback on error
      if (context?.previousUsers) {
        queryClient.setQueryData(['users', roleFilter], context.previousUsers);
      }
      if (context?.previousStats) {
        queryClient.setQueryData(['user-ticket-stats'], context.previousStats);
      }
      toast.error(error.response?.data?.message || 'Failed to delete team member');
    },
    // Always refetch to ensure consistency
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['user-ticket-stats'] });
    },
  });

  const handleDeleteClick = (user: any, e: React.MouseEvent) => {
    e.stopPropagation();
    setUserToDelete(user);
    setDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = () => {
    if (!userToDelete) return;
    deleteMutation.mutate(userToDelete.id);
  };

  const handleEditClick = (userId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    router.push(`/team/${userId}/edit`);
  };

  return (
    <div className="flex-1 space-y-4 p-8 pt-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight">Team</h2>
          <p className="text-muted-foreground">
            {isAdmin
              ? 'View and manage your support team members'
              : 'View your support team members'}
          </p>
        </div>
        {isAdmin && (
          <Button onClick={() => router.push('/team/new')}>
            <Users className="mr-2 h-4 w-4" />
            Add Team Member
          </Button>
        )}
      </div>

      {/* Stats Overview */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Total Members</p>
                <p className="text-2xl font-bold">{users.length}</p>
              </div>
              <Users className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Active Agents</p>
                <p className="text-2xl font-bold">
                  {users.filter((u: any) => u.is_active && u.role === 'agent').length}
                </p>
              </div>
              <UserIcon className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Administrators</p>
                <p className="text-2xl font-bold">
                  {users.filter((u: any) => u.role === 'admin').length}
                </p>
              </div>
              <Shield className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters and Search */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search team members..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-full sm:w-[180px]">
                <SelectValue placeholder="Filter by Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                <SelectItem value="admin">Administrators</SelectItem>
                <SelectItem value="agent">Agents</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Team Members Table */}
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Team Member</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                {isAdmin && (
                  <>
                    <TableHead className="text-center">Total Tickets</TableHead>
                    <TableHead className="text-center">Open</TableHead>
                    <TableHead className="text-center">Resolved</TableHead>
                  </>
                )}
                <TableHead>Joined</TableHead>
                {isAdmin && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 8 : 4} className="text-center py-8">
                    <div className="flex justify-center">
                      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredUsers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={isAdmin ? 8 : 4} className="text-center py-8">
                    No team members found
                  </TableCell>
                </TableRow>
              ) : (
                filteredUsers.map((user: any) => {
                  const stats = calculateUserStats(user.id);
                  const initials = getInitials(user.name);

                  return (
                    <TableRow
                      key={user.id}
                      className={isAdmin ? "cursor-pointer hover:bg-accent/50" : ""}
                      onClick={isAdmin ? () => router.push(`/team/${user.id}`) : undefined}
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <Avatar className="h-10 w-10">
                            <AvatarImage src={user.avatar_url} />
                            <AvatarFallback>{initials}</AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium">{user.name}</p>
                            <p className="text-sm text-muted-foreground">{user.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div onClick={(e) => e.stopPropagation()}>
                          {getRoleBadge(user.role)}
                        </div>
                      </TableCell>
                      <TableCell>
                        {(() => {
                          // Check if user was active in the last 5 minutes
                          const lastActive = user.last_active_at ? new Date(user.last_active_at) : null;
                          const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
                          const isOnline = lastActive && lastActive > fiveMinutesAgo;

                          return isOnline ? (
                            <Badge variant="outline" className="gap-1">
                              <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
                              Online
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="gap-1">
                              <span className="h-2 w-2 rounded-full bg-gray-400" />
                              Offline
                            </Badge>
                          );
                        })()}
                      </TableCell>
                      {isAdmin && (
                        <>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Ticket className="h-4 w-4 text-muted-foreground" />
                              <span className="font-medium">{stats.total}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <Clock className="h-4 w-4 text-yellow-500" />
                              <span className="font-medium">{stats.open}</span>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-1">
                              <CheckCircle className="h-4 w-4 text-green-500" />
                              <span className="font-medium">{stats.closed}</span>
                            </div>
                          </TableCell>
                        </>
                      )}
                      <TableCell>
                        <div className="flex items-center gap-1 text-sm text-muted-foreground">
                          <Calendar className="h-3 w-3" />
                          {user.created_at ? format(new Date(user.created_at), 'MMM yyyy') : '-'}
                        </div>
                      </TableCell>
                      {isAdmin && (
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => handleEditClick(user.id, e)}
                              className="h-8 w-8 p-0"
                            >
                              <Pencil className="h-4 w-4" />
                              <span className="sr-only">Edit member</span>
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => handleDeleteClick(user, e)}
                              className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                              <span className="sr-only">Delete member</span>
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Team Member</AlertDialogTitle>
            <AlertDialogDescription className="space-y-3">
              <p>
                Are you sure you want to delete <strong>{userToDelete?.name}</strong>? This action cannot be undone.
              </p>
              <div className="rounded-md bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 p-3">
                <p className="text-sm text-amber-900 dark:text-amber-200">
                  <strong>Note:</strong> All tickets currently assigned to this user will be automatically unassigned.
                  The tickets will remain in the system and can be reassigned to other team members.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              disabled={deleteMutation.isPending}
              className="bg-red-600 hover:bg-red-700"
            >
              {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}