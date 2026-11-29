import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  Bell,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Copy,
  Download,
  FileUp,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  CheckCheck,
  Trash2,
  Upload,
  UserRound,
  Video,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { supabase } from './lib/supabase';

type Tab =
  | 'messages'
  | 'meetings'
  | 'calendar'
  | 'dashboard'
  | 'tasks'
  | 'docs'
  | 'history'
  | 'inbox'
  | 'profile';
type HistoryFilter = 'all' | 'tasks' | 'meetings';
type Workspace = { id: string; name: string; owner_id: string };
type Channel = { id: string; workspace_id: string; name: string };
type Profile = {
  id: string;
  full_name: string | null;
  status: string | null;
  avatar_url: string | null;
  role: 'leader' | 'member' | null;
  leader_id: string | null;
};
type TeamMessage = {
  id: string;
  channel_id: string;
  sender_id: string;
  user_id?: string;
  leader_group_id?: string | null;
  content: string;
  created_at: string;
  read_by?: string[] | null;
  attachment_url?: string | null;
  attachment_name?: string | null;
  attachment_type?: 'image' | 'file' | null;
};
type TeamPresence = {
  user_id: string;
  full_name: string;
  isTyping: boolean;
};
type Task = {
  id: string;
  workspace_id: string;
  title: string;
  description?: string | null;
  due_date?: string | null;
  reference_link?: string | null;
  status: 'todo' | 'in_progress' | 'done';
  created_at?: string;
  updated_at?: string;
  completed_at?: string;
  completed_by?: string | null;
  review_status?: 'pending' | 'revision' | 'well_done' | null;
  review_note?: string | null;
  created_by?: string;
  target_type?: 'team' | 'personal';
  assignee_id?: string | null;
  instruction_file_url?: string | null;
  instruction_file_name?: string | null;
  submission_file_url?: string | null;
  submission_file_name?: string | null;
};
type WorkspaceMember = {
  id: string;
  full_name: string;
  role: string;
  leader_id?: string | null;
  status?: string | null;
};
type TeamEvent = {
  id: string;
  workspace_id: string;
  title: string;
  start_time: string;
  end_time: string;
  meeting_room_id: string | null;
  meeting_type?: 'online' | 'offline' | null;
  location?: string | null;
  created_by?: string;
};
type DocumentRecord = {
  id: string;
  workspace_id: string;
  title: string;
  content: string;
  created_by?: string;
  created_at?: string;
  updated_at?: string;
};
type DocumentRevision = {
  id: string;
  document_id: string;
  title: string;
  content: string;
  saved_by: string;
  created_at: string;
};
type NotificationRecord = {
  id: string;
  workspace_id: string;
  user_id?: string;
  type?: string;
  title: string;
  content: string;
  created_at: string;
  is_read?: boolean;
};
type PresenceStatus = 'Aktif bekerja' | 'Fokus / Rapat' | 'Istirahat';
type ModalType = 'help' | null;
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
};

const navigation: { id: Tab; label: string; icon: LucideIcon }[] = [
  { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard },
  { id: 'messages', label: 'Pesan', icon: MessageSquare },
  { id: 'meetings', label: 'Rapat Video', icon: Video },
  { id: 'calendar', label: 'Kalender', icon: CalendarDays },
  { id: 'tasks', label: 'Tugas', icon: CheckSquare },
  { id: 'docs', label: 'Notulensi', icon: FileText },
  { id: 'history', label: 'History', icon: History },
  { id: 'inbox', label: 'Kotak Masuk', icon: Bell },
];

const statusOptions: { value: PresenceStatus; label: string; emoji: string }[] = [
  { value: 'Aktif bekerja', label: 'Aktif bekerja', emoji: '🟢' },
  { value: 'Fokus / Rapat', label: 'Fokus / Rapat', emoji: '🎧' },
  { value: 'Istirahat', label: 'Istirahat', emoji: '🌴' },
];

const taskColumns: { status: Task['status']; label: string; color: string }[] = [
  { status: 'todo', label: 'To Do', color: 'bg-slate-400' },
  { status: 'in_progress', label: 'In Progress', color: 'bg-amber-400' },
  { status: 'done', label: 'Done', color: 'bg-emerald-400' },
];

const defaultChannels = ['general'];

function getMeetingLink(event: TeamEvent) {
  const room = event.meeting_room_id || event.id;
  return `https://meet.jit.si/${encodeURIComponent(room)}`;
}

function isOnlineEvent(event: TeamEvent) {
  return event.meeting_type === 'online' || (!event.meeting_type && Boolean(event.meeting_room_id));
}

function getHistoryPersonName(
  userId: string | undefined,
  members: WorkspaceMember[],
  leaders: { id: string; full_name: string }[],
  currentUserId?: string,
  currentUserName?: string | null
) {
  if (!userId) return 'Tidak diketahui';
  return (
    members.find((member) => member.id === userId)?.full_name ||
    leaders.find((leader) => leader.id === userId)?.full_name ||
    (userId === currentUserId ? currentUserName || 'Anda' : 'Anggota')
  );
}

function getTaskHistoryDate(task: Task) {
  return task.completed_at || task.updated_at || task.created_at;
}

function getMessageSenderId(message: TeamMessage) {
  return message.user_id || message.sender_id;
}

function toDateTimeLocalValue(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function csvCell(value: string | null | undefined) {
  const text = value ?? '';
  const safeText = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

function formatTaskDeadline(dueDate: string | null | undefined) {
  if (!dueDate) return null;
  const date = new Date(dueDate);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [search, setSearch] = useState('');
  const [showCreateMenu, setShowCreateMenu] = useState(false);
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [notice, setNotice] = useState('');
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [busy, setBusy] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [signupRole, setSignupRole] = useState<'leader' | 'member'>('member');
  const [signupLeaderId, setSignupLeaderId] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [authError, setAuthError] = useState('');
  const [leaders, setLeaders] = useState<{ id: string; full_name: string }[]>([]);

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [activeChannel, setActiveChannel] = useState<Channel | null>(null);
  const [messages, setMessages] = useState<TeamMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [chatAttachmentBusy, setChatAttachmentBusy] = useState(false);
  const chatAttachmentInputRef = useRef<HTMLInputElement>(null);
  const [onlineMembers, setOnlineMembers] = useState<TeamPresence[]>([]);
  const [readTooltipMessageId, setReadTooltipMessageId] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDescription, setNewTaskDescription] = useState('');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [newTaskReferenceLink, setNewTaskReferenceLink] = useState('');
  const [taskTargetType, setTaskTargetType] = useState<'team' | 'personal'>('team');
  const [taskAssigneeId, setTaskAssigneeId] = useState('');
  const [taskInstructionFile, setTaskInstructionFile] = useState<File | null>(null);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [taskUploadBusyId, setTaskUploadBusyId] = useState<string | null>(null);
  const [events, setEvents] = useState<TeamEvent[]>([]);
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventDate, setNewEventDate] = useState('');
  const [newEventMeetingType, setNewEventMeetingType] = useState<'online' | 'offline'>('online');
  const [newEventLocation, setNewEventLocation] = useState('');
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null);
  const [isCreatingNote, setIsCreatingNote] = useState(false);
  const [newDocumentTitle, setNewDocumentTitle] = useState('');
  const [newDocumentContent, setNewDocumentContent] = useState('');
  const [isEditingDocument, setIsEditingDocument] = useState(false);
  const [documentTitle, setDocumentTitle] = useState('');
  const [documentContent, setDocumentContent] = useState('');
  const documentTitleInputRef = useRef<HTMLInputElement>(null);
  const documentContentInputRef = useRef<HTMLTextAreaElement>(null);
  const focusDocumentAfterSelectRef = useRef(false);
  const [documentRevisions, setDocumentRevisions] = useState<DocumentRevision[]>([]);
  const [selectedRevisionId, setSelectedRevisionId] = useState<string | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [settingsFullName, setSettingsFullName] = useState('');
  const [settingsWorkspaceName, setSettingsWorkspaceName] = useState('');
  const [settingsAvatarUrl, setSettingsAvatarUrl] = useState('');
  const [settingsRole, setSettingsRole] = useState<'leader' | 'member'>('member');
  const [settingsLeaderId, setSettingsLeaderId] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const presenceChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const typingStatusRef = useRef(false);
  const markingReadMessageIdsRef = useRef(new Set<string>());
  const activeLeaderId =
    profile?.role === 'leader'
      ? session?.user.id ?? null
      : profile?.role === 'member'
        ? profile.leader_id
        : null;
  const teamUserIds = useMemo(
    () =>
      new Set([
        ...(activeLeaderId ? [activeLeaderId] : []),
        ...(profile?.role === 'member' && profile.leader_id === activeLeaderId
          ? [profile.id]
          : []),
        ...members
          .filter((member) => member.leader_id === activeLeaderId)
          .map((member) => member.id),
      ]),
    [activeLeaderId, members, profile]
  );
  const teamMessages = useMemo(
    () =>
      messages.filter(
        (message) =>
          Boolean(
            activeLeaderId &&
              message.channel_id === activeChannel?.id &&
              (message.leader_group_id === activeLeaderId ||
                teamUserIds.has(getMessageSenderId(message)))
          )
      ),
    [activeChannel?.id, activeLeaderId, messages, teamUserIds]
  );
  const messageSenderNames = useMemo(
    () =>
      new Map(
        [
          ...members.map((member) => [member.id, member.full_name] as const),
          ...(profile ? [[profile.id, profile.full_name || 'Anggota'] as const] : []),
        ]
      ),
    [members, profile]
  );

  const showError = useCallback((message: string) => {
    setNoticeIsError(true);
    setNotice(message);
  }, []);
  const showSuccess = useCallback((message: string) => {
    setNoticeIsError(false);
    setNotice(message);
  }, []);
  const trackTypingStatus = useCallback(
    (isTyping: boolean) => {
      typingStatusRef.current = isTyping;
      if (typingTimeoutRef.current !== null) {
        window.clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }

      const channel = presenceChannelRef.current;
      if (!channel || !session?.user) return;

      void (async () => {
        try {
          await channel.track({
            user_id: session.user.id,
            full_name: profile?.full_name || session.user.email || 'Anggota',
            isTyping,
          });
        } catch {
          return;
        }
      })();
    },
    [profile, session]
  );
  const navigateToTab = (tab: Tab) => {
    setActiveTab(tab);
    setActiveModal(null);
    setMobileDrawerOpen(false);
  };
  const openProfilePage = () => {
    setSettingsFullName(profile?.full_name || '');
    setSettingsWorkspaceName(workspace?.name || '');
    setSettingsAvatarUrl(profile?.avatar_url || '');
    setSettingsRole(profile?.role || (isWorkspaceLeader ? 'leader' : 'member'));
    setSettingsLeaderId(profile?.leader_id || '');
    setNotice('');
    navigateToTab('profile');
  };
  const handleAvatarFile = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showError('Pilih file gambar untuk foto profil.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      showError('Ukuran gambar maksimal 2 MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSettingsAvatarUrl(reader.result);
        setNotice('');
      } else {
        showError('File gambar tidak dapat dibaca.');
      }
    };
    reader.onerror = () => showError('Gagal membaca file gambar.');
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) setAuthError(error.message);
      setSession(data.session);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
      if (_event === 'SIGNED_IN') {
        setActiveTab('dashboard');
        setWorkspace(null);
        setProfile(null);
        setActiveChannel(null);
        setMessages([]);
        setOnlineMembers([]);
        setTasks([]);
        setMembers([]);
        setEvents([]);
        setDocuments([]);
        setDocumentRevisions([]);
        setSelectedRevisionId(null);
        setNotifications([]);
      }
      if (!nextSession) {
        setWorkspace(null);
        setProfile(null);
        setActiveChannel(null);
        setMessages([]);
        setOnlineMembers([]);
        setTasks([]);
        setMembers([]);
        setEvents([]);
        setDocuments([]);
        setDocumentRevisions([]);
        setSelectedRevisionId(null);
        setNotifications([]);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 30_000);
    const initialTimer = window.setTimeout(() => setCurrentTime(Date.now()), 0);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(initialTimer);
    };
  }, []);

  useEffect(() => {
    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const installApplication = async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      setInstallPrompt(null);
      if (outcome === 'accepted') showSuccess('Team-Hub berhasil dipasang.');
    } catch (error) {
      showError(
        `Aplikasi tidak dapat dipasang: ${error instanceof Error ? error.message : 'terjadi kesalahan'}`
      );
    }
  };

  useEffect(() => {
    if (!isSignUp) return;
    let active = true;
    void supabase
      .from('profiles')
      .select('id, full_name')
      .eq('role', 'leader')
      .order('full_name')
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setAuthError(`Daftar Leader tidak dapat dimuat: ${error.message}`);
          return;
        }
        setLeaders(
          (data ?? []).map((leader) => ({
            id: leader.id,
            full_name: leader.full_name || 'Leader',
          }))
        );
      });
    return () => {
      active = false;
    };
  }, [isSignUp]);

  useEffect(() => {
    const handleKeyboardShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCollapsed(false);
        window.setTimeout(() => searchInputRef.current?.focus(), 0);
      }
      if (event.key === 'Escape') {
        setActiveModal(null);
        setShowCreateMenu(false);
        setSearch('');
      }
    };
    window.addEventListener('keydown', handleKeyboardShortcut);
    return () => window.removeEventListener('keydown', handleKeyboardShortcut);
  }, []);

  const refreshWorkspace = useCallback(async (user: User) => {
    const { data: firstWorkspace, error: workspaceError } = await supabase
      .from('workspaces')
      .select('*')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (workspaceError) throw workspaceError;

    let currentWorkspace = firstWorkspace as Workspace | null;
    if (!currentWorkspace) {
      const { data: createdWorkspace, error: createError } = await supabase
        .from('workspaces')
        .insert({ name: 'Team-Hub Utama', owner_id: user.id })
        .select()
        .single();
      if (createError) throw createError;
      if (!createdWorkspace) throw new Error('Supabase tidak mengembalikan ruang kerja baru.');
      currentWorkspace = createdWorkspace as Workspace;
    }

    if (!currentWorkspace) throw new Error('Ruang kerja tidak berhasil dimuat atau dibuat.');
    setWorkspace(currentWorkspace);
    const { error: membershipLookupError, data: existingMembership } = await supabase
      .from('workspace_members')
      .select('user_id')
      .eq('workspace_id', currentWorkspace.id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (membershipLookupError) throw membershipLookupError;
    if (!existingMembership) {
      const { error: memberError } = await supabase.from('workspace_members').insert({
        workspace_id: currentWorkspace.id,
        user_id: user.id,
        role: 'member',
      });
      if (memberError) throw memberError;
    }

    const { data: profileRow, error: profileError } = await supabase
      .from('profiles')
      .select('id, full_name, status, avatar_url, role, leader_id')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (profileRow) setProfile(profileRow as Profile);
    const activeLeaderId =
      profileRow?.role === 'leader'
        ? user.id
        : profileRow?.role === 'member'
          ? profileRow.leader_id
          : null;

    const [
      { data: leaderProfileRows, error: leaderProfileError },
      { data: assignedProfileRows, error: assignedProfilesError },
    ] = activeLeaderId
      ? await Promise.all([
          supabase
            .from('profiles')
            .select('id, full_name, role, leader_id, status')
            .eq('id', activeLeaderId),
          supabase
            .from('profiles')
            .select('id, full_name, role, leader_id, status')
            .eq('leader_id', activeLeaderId),
        ])
      : [{ data: [], error: null }, { data: [], error: null }];
    const loadedMembers: WorkspaceMember[] = [
      ...(leaderProfileRows ?? []),
      ...(assignedProfileRows ?? []),
    ].map((member) => ({
      id: member.id,
      full_name: member.full_name || 'Anggota',
      role: member.role || 'member',
      leader_id: member.leader_id || null,
      status: member.status || null,
    }));
    const groupUserIds = [
      ...(activeLeaderId ? [activeLeaderId] : []),
      ...(profileRow?.role === 'member' && profileRow.leader_id === activeLeaderId
        ? [user.id]
        : []),
      ...loadedMembers
        .filter((member) => member.leader_id === activeLeaderId)
        .map((member) => member.id),
    ];

    const [
      { data: channelRows, error: channelError },
      { data: leaderRows, error: leadersError },
      { data: taskRows, error: taskError },
      { data: eventRows, error: eventError },
      { data: documentRows, error: documentError },
      { data: notificationRows, error: notificationError },
    ] = await Promise.all([
      supabase.from('channels').select('*').eq('workspace_id', currentWorkspace.id).order('name'),
      supabase
        .from('profiles')
        .select('id, full_name')
        .eq('role', 'leader')
        .order('full_name'),
      activeLeaderId
        ? supabase
            .from('tasks')
            .select('*')
            .eq('workspace_id', currentWorkspace.id)
            .eq('created_by', activeLeaderId)
            .order('created_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      activeLeaderId
        ? supabase
            .from('events')
            .select('*')
            .eq('workspace_id', currentWorkspace.id)
            .eq('created_by', activeLeaderId)
            .order('start_time')
        : Promise.resolve({ data: [], error: null }),
      groupUserIds.length > 0
        ? supabase
            .from('documents')
            .select('*')
            .eq('workspace_id', currentWorkspace.id)
            .in('created_by', groupUserIds)
            .order('updated_at', { ascending: false })
        : Promise.resolve({ data: [], error: null }),
      supabase
        .from('notifications')
        .select('*')
        .eq('workspace_id', currentWorkspace.id)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false }),
    ]);

    const errors = [
      channelError,
      leadersError,
      taskError,
      eventError,
      documentError,
      notificationError,
      leaderProfileError,
      assignedProfilesError,
    ].filter((error) => error !== null);
    if (errors.length > 0) {
      showError(
        `Gagal memuat data: ${errors.map((error) => error.message).join(' · ')}`
      );
    }

    let loadedChannels = (channelRows ?? []) as Channel[];
    if (!channelError) {
      const missingChannels = defaultChannels.filter(
        (name) => !loadedChannels.some((channel) => channel.name === name)
      );
      if (missingChannels.length > 0) {
        const { data: insertedChannels, error: seedError } = await supabase
          .from('channels')
          .insert(missingChannels.map((name) => ({ workspace_id: currentWorkspace.id, name })))
          .select();
        if (seedError) {
          showError(`Gagal menyiapkan kanal: ${seedError.message}`);
        } else if (insertedChannels) {
          loadedChannels = [...loadedChannels, ...(insertedChannels as Channel[])].sort((a, b) =>
            a.name.localeCompare(b.name)
          );
        }
      }
    }

    setActiveChannel((selected) => {
      if (selected && loadedChannels.some((channel) => channel.id === selected.id)) {
        return loadedChannels.find((channel) => channel.id === selected.id) ?? null;
      }
      return loadedChannels.find((channel) => channel.name === 'general') ?? loadedChannels[0] ?? null;
    });
    if (leaderRows) {
      setLeaders(
        leaderRows.map((leader) => ({
          id: leader.id,
          full_name: leader.full_name || 'Leader',
        }))
      );
    }
    setMembers(loadedMembers);
    if (taskRows) {
      setTasks(
        (taskRows as Task[]).filter(
          (task) =>
            task.created_by === activeLeaderId &&
            (profileRow?.role !== 'member' ||
              task.target_type === 'team' ||
              (task.target_type === 'personal' && task.assignee_id === user.id))
        )
      );
    }
    if (eventRows) {
      setEvents(
        (eventRows as TeamEvent[]).filter((event) => event.created_by === activeLeaderId)
      );
    }
    if (documentRows) {
      const teamUserIds = new Set([
        ...(activeLeaderId ? [activeLeaderId] : []),
        ...loadedMembers.map((member) => member.id),
      ]);
      setDocuments(
        (documentRows as DocumentRecord[]).filter(
          (document) => Boolean(document.created_by && teamUserIds.has(document.created_by))
        )
      );
    }
    if (notificationRows) setNotifications(notificationRows as NotificationRecord[]);
  }, [showError]);

  useEffect(() => {
    if (!session?.user) return;
    // Supabase reads complete asynchronously and then populate the signed-in workspace state.
    const timer = window.setTimeout(() => {
      void refreshWorkspace(session.user).catch((error: Error) =>
        showError(`Gagal memuat workspace: ${error.message}`)
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [refreshWorkspace, session, showError]);

  useEffect(() => {
    if (!session?.user || !workspace) return;
    let active = true;
    const notificationChannel = supabase
      .channel(`notifications-${session.user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${session.user.id}`,
        },
        (payload) => {
          if (!active) return;
          const notification = payload.new as NotificationRecord;
          if (notification.workspace_id === workspace.id) {
            setNotifications((previous) =>
              previous.some((item) => item.id === notification.id)
                ? previous
                : [notification, ...previous]
            );
          }
        }
      )
      .subscribe();
    return () => {
      active = false;
      void supabase.removeChannel(notificationChannel);
    };
  }, [session, workspace]);

  useEffect(() => {
    if (!session?.user || !workspace || !activeLeaderId) return;

    let active = true;
    const channel = supabase.channel(`team-presence-${workspace.id}`, {
      config: { presence: { key: session.user.id } },
    });
    presenceChannelRef.current = channel;

    const syncOnlineMembers = () => {
      const usersById = new Map<string, TeamPresence>();
      Object.values(channel.presenceState<TeamPresence>())
        .flat()
        .forEach((presence) => {
          if (!teamUserIds.has(presence.user_id)) return;
          const previous = usersById.get(presence.user_id);
          usersById.set(presence.user_id, {
            ...presence,
            isTyping: Boolean(presence.isTyping || previous?.isTyping),
          });
        });
      if (active) setOnlineMembers([...usersById.values()]);
    };

    channel
      .on('presence', { event: 'sync' }, syncOnlineMembers)
      .on('presence', { event: 'join' }, syncOnlineMembers)
      .on('presence', { event: 'leave' }, syncOnlineMembers)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          trackTypingStatus(typingStatusRef.current);
          if (typingStatusRef.current) {
            typingTimeoutRef.current = window.setTimeout(
              () => trackTypingStatus(false),
              2000
            );
          }
        }
      });

    return () => {
      active = false;
      if (presenceChannelRef.current === channel) presenceChannelRef.current = null;
      if (typingTimeoutRef.current !== null) {
        window.clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      void supabase.removeChannel(channel);
    };
  }, [activeLeaderId, session, teamUserIds, trackTypingStatus, workspace]);

  const fetchMessages = useCallback(async (isActive: () => boolean = () => true) => {
    if (!activeChannel || !activeLeaderId) {
      if (isActive()) setMessages([]);
      return;
    }

    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('channel_id', activeChannel.id)
      .or(
        `leader_group_id.eq.${activeLeaderId},sender_id.in.(${[...teamUserIds].join(',')})`
      )
      .order('created_at', { ascending: true });

    if (error) {
      if (isActive()) showError(`Gagal memuat pesan: ${error.message}`);
      return;
    }

    if (data && isActive()) {
      setMessages(
        (data as TeamMessage[]).filter(
          (message) =>
            message.leader_group_id === activeLeaderId ||
            teamUserIds.has(getMessageSenderId(message))
        )
      );
    }
  }, [activeChannel, activeLeaderId, showError, teamUserIds]);

  useEffect(() => {
    if (!activeChannel || !activeLeaderId) {
      return;
    }

    let active = true;
    const belongsToTeam = (message: TeamMessage) =>
      message.leader_group_id === activeLeaderId ||
      teamUserIds.has(getMessageSenderId(message));
    const realtimeChannel = supabase
      .channel(`messages-${activeChannel.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `channel_id=eq.${activeChannel.id}`,
        },
        (payload) => {
          const row = payload.new as TeamMessage;
          if (!belongsToTeam(row)) return;
          if (active) {
            setMessages((previous) =>
              previous.some((message) => message.id === row.id)
                ? previous
                : [...previous, row]
            );
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'messages',
          filter: `channel_id=eq.${activeChannel.id}`,
        },
        (payload) => {
          const row = payload.new as TeamMessage;
          if (!active) return;
          if (!belongsToTeam(row)) {
            setMessages((previous) => previous.filter((message) => message.id !== row.id));
            return;
          }
          setMessages((previous) =>
            previous.map((message) =>
              message.id === row.id
                ? { ...message, ...row }
                : message
            )
          );
        }
      )
      .subscribe();

    const initialFetch = window.setTimeout(() => {
      void fetchMessages(() => active);
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(initialFetch);
      void supabase.removeChannel(realtimeChannel);
    };
  }, [activeChannel, activeLeaderId, fetchMessages, showError, teamUserIds]);

  useEffect(() => {
    if (activeTab !== 'messages' || !activeChannel) return;

    let active = true;
    const interval = window.setInterval(() => {
      void fetchMessages(() => active);
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [activeTab, activeChannel, fetchMessages]);

  useEffect(() => {
    const userId = session?.user.id;
    if (activeTab !== 'messages' || !userId || teamMessages.length === 0) return;

    let active = true;
    const unreadMessages = teamMessages.filter(
      (message) =>
        getMessageSenderId(message) !== userId &&
        !message.read_by?.includes(userId) &&
        !markingReadMessageIdsRef.current.has(message.id)
    );

    unreadMessages.forEach((message) => {
      markingReadMessageIdsRef.current.add(message.id);
      void (async () => {
        try {
          const { data: currentMessage, error: readError } = await supabase
            .from('messages')
            .select('read_by')
            .eq('id', message.id)
            .maybeSingle();

          if (readError) {
            markingReadMessageIdsRef.current.delete(message.id);
            return;
          }
          if (!currentMessage) {
            markingReadMessageIdsRef.current.delete(message.id);
            return;
          }

          const readBy = Array.isArray(currentMessage.read_by)
            ? (currentMessage.read_by as string[])
            : [];
          if (readBy.includes(userId)) {
            if (active) {
              setMessages((previous) =>
                previous.map((item) =>
                  item.id === message.id ? { ...item, read_by: readBy } : item
                )
              );
            }
            return;
          }

          const updatedReadBy = [...readBy, userId];
          const { error: updateError } = await supabase
            .from('messages')
            .update({ read_by: updatedReadBy })
            .eq('id', message.id);

          if (updateError) {
            markingReadMessageIdsRef.current.delete(message.id);
            return;
          }

          if (active) {
            setMessages((previous) =>
              previous.map((item) =>
                item.id === message.id ? { ...item, read_by: updatedReadBy } : item
              )
            );
          }
        } catch {
          markingReadMessageIdsRef.current.delete(message.id);
        }
      })();
    });

    return () => {
      active = false;
    };
  }, [activeTab, session?.user.id, showError, teamMessages]);

  const filteredMessages = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return teamMessages;
    return teamMessages.filter((message) => message.content.toLowerCase().includes(term));
  }, [search, teamMessages]);

  const typingMembers = onlineMembers.filter(
    (member) => member.user_id !== session?.user.id && member.isTyping
  );

  const currentUser = session?.user;
  const isWorkspaceLeader = profile?.role
    ? profile.role === 'leader'
    : Boolean(
        currentUser &&
          workspace &&
          (workspace.owner_id === currentUser.id ||
            members.some(
              (member) =>
                member.id === currentUser.id &&
                ['admin', 'leader'].includes(member.role.toLowerCase())
            ))
      );
  const isMember = profile?.role === 'member';
  const visibleTasks = useMemo(
    () =>
      tasks.filter(
        (task) =>
          Boolean(activeLeaderId && task.created_by === activeLeaderId) &&
          (!isMember ||
            task.target_type === 'team' ||
            (task.target_type === 'personal' && task.assignee_id === currentUser?.id))
      ),
    [activeLeaderId, currentUser?.id, isMember, tasks]
  );
  const canEditDocument = (document: DocumentRecord) =>
    isWorkspaceLeader || document.created_by === currentUser?.id;
  const activeTaskCount = visibleTasks.filter(
    (task) => task.status === 'todo' || task.status === 'in_progress'
  ).length;
  const completedTaskCount = visibleTasks.filter((task) => task.status === 'done').length;
  const supervisedMembers = useMemo(
    () =>
      members.filter(
        (member) =>
          member.leader_id === currentUser?.id && member.role.toLowerCase() !== 'leader'
      ),
    [currentUser?.id, members]
  );
  const memberPriorityTasks = useMemo(
    () =>
      visibleTasks
        .filter((task) => task.status === 'in_progress' || task.status === 'todo')
        .sort((a, b) => {
          const statusOrder = { in_progress: 0, todo: 1, done: 2 };
          return (
            statusOrder[a.status] - statusOrder[b.status] ||
            new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
          );
        })
        .slice(0, 5),
    [visibleTasks]
  );
  const memberCompletedTasks = useMemo(
    () =>
      visibleTasks.filter(
        (task) =>
          task.status === 'done' &&
          (task.completed_by === currentUser?.id ||
            (task.target_type === 'personal' && task.assignee_id === currentUser?.id))
      ),
    [currentUser?.id, visibleTasks]
  );
  const memberOnTimeTasks = memberCompletedTasks.filter((task) => {
    if (!task.due_date) return false;
    const completedAt = task.completed_at || task.updated_at;
    return Boolean(
      completedAt &&
        new Date(completedAt).getTime() <= new Date(task.due_date).getTime()
    );
  });
  const memberDueCompletedTasks = memberCompletedTasks.filter(
    (task) => Boolean(task.due_date && (task.completed_at || task.updated_at))
  );
  const memberOnTimeRate = memberDueCompletedTasks.length
    ? Math.round((memberOnTimeTasks.length / memberDueCompletedTasks.length) * 100)
    : null;
  const tasksWithUpcomingDeadlines = useMemo(
    () =>
      visibleTasks
        .filter((task) => task.status !== 'done' && Boolean(formatTaskDeadline(task.due_date)))
        .sort(
          (a, b) =>
            new Date(a.due_date || 0).getTime() - new Date(b.due_date || 0).getTime()
        )
        .slice(0, 3),
    [visibleTasks]
  );
  const filteredTasks = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term
      ? visibleTasks.filter(
          (task) =>
            task.title.toLowerCase().includes(term) ||
            task.description?.toLowerCase().includes(term)
        )
      : visibleTasks;
  }, [search, visibleTasks]);

  const filteredDocuments = useMemo(() => {
    const term = search.trim().toLowerCase();
    return term
      ? documents.filter(
          (document) =>
            document.title.toLowerCase().includes(term) ||
            document.content.toLowerCase().includes(term)
        )
      : documents;
  }, [documents, search]);

  const globalSearchGroups = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (term.length < 2) return [];
    return [
      {
        label: 'Pesan Obrolan',
        tab: 'messages' as const,
        items: teamMessages
          .filter((message) => message.content.toLowerCase().includes(term))
          .map((message) => ({
            id: message.id,
            title: messageSenderNames.get(getMessageSenderId(message)) || 'Pesan obrolan',
            detail: message.content,
          })),
      },
      {
        label: 'Tugas Tim',
        tab: 'tasks' as const,
        items: visibleTasks
          .filter(
            (task) =>
              task.title.toLowerCase().includes(term) ||
              task.description?.toLowerCase().includes(term)
          )
          .map((task) => ({
            id: task.id,
            title: task.title,
            detail: task.description || 'Tidak ada perintah tugas.',
          })),
      },
      {
        label: 'Notulensi',
        tab: 'docs' as const,
        items: documents
          .filter(
            (document) =>
              document.title.toLowerCase().includes(term) ||
              document.content.toLowerCase().includes(term)
          )
          .map((document) => ({
            id: document.id,
            title: document.title,
            detail: document.content || 'Notulensi kosong.',
          })),
      },
      {
        label: 'Agenda Kalender',
        tab: 'calendar' as const,
        items: events
          .filter(
            (event) =>
              event.title.toLowerCase().includes(term) ||
              event.location?.toLowerCase().includes(term)
          )
          .map((event) => ({
            id: event.id,
            title: event.title,
            detail: event.location || 'Agenda tim',
          })),
      },
    ];
  }, [documents, events, messageSenderNames, search, teamMessages, visibleTasks]);

  const historyTasks = useMemo(() => {
    const term = historySearch.trim().toLowerCase();
    return visibleTasks
      .filter((task) => task.status === 'done' || Boolean(task.submission_file_url))
      .sort((a, b) => {
        const aTime = getTaskHistoryDate(a);
        const bTime = getTaskHistoryDate(b);
        return new Date(bTime || 0).getTime() - new Date(aTime || 0).getTime();
      })
      .filter((task) => {
        if (!term) return true;
        const leaderName = getHistoryPersonName(
          task.created_by,
          members,
          leaders,
          currentUser?.id,
          profile?.full_name
        );
        const executorId = task.completed_by || task.assignee_id;
        const executorName = executorId
          ? getHistoryPersonName(
              executorId,
              members,
              leaders,
              currentUser?.id,
              profile?.full_name
            )
          : 'Seluruh Tim';
        return [
          task.title,
          task.description,
          task.instruction_file_name,
          task.submission_file_name,
          leaderName,
          executorName,
        ]
          .filter(Boolean)
          .some((value) => value?.toLowerCase().includes(term));
      });
  }, [currentUser?.id, historySearch, leaders, members, profile?.full_name, visibleTasks]);
  const historyEvents = useMemo(() => {
    const term = historySearch.trim().toLowerCase();
    return [...events]
      .sort(
        (a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
      )
      .filter((event) => {
        if (!term) return true;
        const organizerName = getHistoryPersonName(
          event.created_by,
          members,
          leaders,
          currentUser?.id,
          profile?.full_name
        );
        const meetingType = isOnlineEvent(event) ? 'rapat online' : 'rapat offline';
        return [event.title, event.location, organizerName, meetingType]
          .filter(Boolean)
          .some((value) => value?.toLowerCase().includes(term));
      });
  }, [currentUser?.id, events, historySearch, leaders, members, profile?.full_name]);

  const downloadHistoryCsv = () => {
    const taskRows =
      historyFilter === 'meetings'
        ? []
        : historyTasks.map((task) => [
            'Tugas',
            task.title,
            task.description || '',
            getHistoryPersonName(
              task.created_by,
              members,
              leaders,
              currentUser?.id,
              profile?.full_name
            ),
            task.completed_by || task.assignee_id
              ? getHistoryPersonName(
                  task.completed_by || task.assignee_id || undefined,
                  members,
                  leaders,
                  currentUser?.id,
                  profile?.full_name
                )
              : 'Seluruh Tim',
            getTaskHistoryDate(task)
              ? new Date(getTaskHistoryDate(task)!).toLocaleString('id-ID')
              : '',
            task.due_date ? new Date(task.due_date).toLocaleString('id-ID') : '',
            task.status,
            '',
            '',
            task.instruction_file_url || '',
            task.submission_file_url || '',
            '',
          ]);
    const eventRows =
      historyFilter === 'tasks'
        ? []
        : historyEvents.map((event) => [
            'Rapat',
            event.title,
            '',
            getHistoryPersonName(
              event.created_by,
              members,
              leaders,
              currentUser?.id,
              profile?.full_name
            ),
            '',
            new Date(event.start_time).toLocaleString('id-ID'),
            '',
            '',
            isOnlineEvent(event) ? 'Online' : event.meeting_type === 'offline' ? 'Offline' : 'Agenda',
            event.location || '',
            '',
            '',
            isOnlineEvent(event) ? getMeetingLink(event) : '',
          ]);
    const rows = [
      [
        'Jenis',
        'Judul',
        'Deskripsi',
        'Leader / Penjadwal',
        'Pelaksana',
        'Tanggal',
        'Tenggat Waktu',
        'Status',
        'Tipe Rapat',
        'Lokasi',
        'Dokumen Tugas',
        'Dokumen Hasil',
        'Link Rapat',
      ],
      ...taskRows,
      ...eventRows,
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `team-hub-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const upcomingEvents = useMemo(
    () => events.filter((event) => new Date(event.end_time).getTime() >= currentTime),
    [currentTime, events]
  );
  const upcomingAgendaEvents = useMemo(
    () =>
      events
        .filter((event) => new Date(event.start_time).getTime() >= currentTime)
        .sort(
          (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
        ),
    [currentTime, events]
  );
  const activeMeetings = useMemo(() => {
    return events.filter(
      (event) =>
        isOnlineEvent(event) &&
        new Date(event.start_time).getTime() <= currentTime &&
        new Date(event.end_time).getTime() >= currentTime
    );
  }, [currentTime, events]);
  const pendingTaskCount = visibleTasks.filter((task) => task.status !== 'done').length;
  const unreadNotificationCount = notifications.filter((notification) => !notification.is_read).length;
  const selectedDocument = documents.find((document) => document.id === selectedDocumentId) ?? null;
  const selectedRevision =
    documentRevisions.find((revision) => revision.id === selectedRevisionId) ?? null;

  useEffect(() => {
    if (!focusDocumentAfterSelectRef.current || !selectedDocument || !isEditingDocument) return;
    focusDocumentAfterSelectRef.current = false;
    const titleInput = documentTitleInputRef.current;
    if (titleInput) {
      titleInput.focus();
      titleInput.setSelectionRange(titleInput.value.length, titleInput.value.length);
      return;
    }
    documentContentInputRef.current?.focus();
  }, [isEditingDocument, selectedDocument, selectedDocumentId]);

  useEffect(() => {
    if (!selectedDocumentId) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void supabase
        .from('document_revisions')
        .select('*')
        .eq('document_id', selectedDocumentId)
        .order('created_at', { ascending: false })
        .then(({ data, error }) => {
          if (error) {
            showError(`Riwayat notulensi tidak dapat dimuat: ${error.message}`);
            return;
          }
          if (active && data) setDocumentRevisions(data as DocumentRevision[]);
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [selectedDocumentId, showError]);

  const handleAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAuthError('');
    const result = isSignUp
      ? await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName.trim() || email.split('@')[0] || 'Pengguna',
              role: signupRole,
              leader_id: signupRole === 'member' ? signupLeaderId : null,
            },
          },
        })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) setAuthError(result.error.message);
  };

  const handleSendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newMessage.trim() || !activeChannel || !session?.user || !activeLeaderId) return;
    const content = newMessage.trim();
    trackTypingStatus(false);
    setNewMessage('');
    const { error } = await supabase.from('messages').insert({
      channel_id: activeChannel.id,
      sender_id: session.user.id,
      leader_group_id: activeLeaderId,
      content,
    });
    if (error) {
      setNewMessage(content);
      showError(`Pesan tidak terkirim: ${error.message}`);
      return;
    }
    await fetchMessages();
  };

  const handleChatAttachment = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || !workspace || !activeChannel || !session?.user || !activeLeaderId) return;

    setChatAttachmentBusy(true);
    const fileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `chat-attachments/${workspace.id}/${crypto.randomUUID()}-${fileName}`;
    const { error: uploadError } = await supabase.storage
      .from('task-files')
      .upload(path, file, { contentType: file.type || undefined });
    if (uploadError) {
      setChatAttachmentBusy(false);
      showError(`Lampiran tidak dapat diunggah: ${uploadError.message}`);
      return;
    }

    const attachmentUrl = supabase.storage.from('task-files').getPublicUrl(path).data.publicUrl;
    const content = newMessage.trim();
    const { error: messageError } = await supabase.from('messages').insert({
      channel_id: activeChannel.id,
      sender_id: session.user.id,
      leader_group_id: activeLeaderId,
      content,
      attachment_url: attachmentUrl,
      attachment_name: file.name,
      attachment_type: file.type.startsWith('image/') ? 'image' : 'file',
    });
    setChatAttachmentBusy(false);
    if (messageError) {
      const { error: cleanupError } = await supabase.storage.from('task-files').remove([path]);
      showError(
        cleanupError
          ? `Lampiran terunggah, tetapi pesan gagal dikirim: ${messageError.message}. File sementara juga gagal dibersihkan: ${cleanupError.message}`
          : `Pesan dengan lampiran tidak terkirim: ${messageError.message}`
      );
      return;
    }

    setNewMessage('');
    trackTypingStatus(false);
    await fetchMessages();
  };

  const recordActivityNotification = async (
    _type: string,
    title: string,
    content: string,
    recipientId = session?.user.id
  ) => {
    if (!workspace || !session?.user) return false;
    if (!recipientId) return false;
    const { data, error } = await supabase
      .from('notifications')
      .insert({
        workspace_id: workspace.id,
        user_id: recipientId,
        title,
        content,
      })
      .select()
      .single();
    if (error) {
      showError(`Aktivitas dibuat, tetapi notifikasi tidak tersimpan: ${error.message}`);
      return false;
    }
    if (recipientId === session.user.id) {
      setNotifications((previous) => [data as NotificationRecord, ...previous]);
    }
    return true;
  };

  const markAllNotificationsRead = async () => {
    if (!workspace || !session?.user) return;
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('workspace_id', workspace.id)
      .eq('user_id', session?.user.id ?? '');
    if (error) {
      showError(`Notifikasi tidak dapat ditandai sudah dibaca: ${error.message}`);
      return;
    }
    setNotifications((previous) => previous.map((item) => ({ ...item, is_read: true })));
    showSuccess('Semua notifikasi ditandai sudah dibaca.');
  };

  const markNotificationRead = async (notificationId: string) => {
    if (!workspace || !session?.user) return;
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .eq('workspace_id', workspace.id)
      .eq('user_id', session.user.id);
    if (error) {
      showError(`Notifikasi tidak dapat ditandai sudah dibaca: ${error.message}`);
      return;
    }
    setNotifications((previous) =>
      previous.map((item) =>
        item.id === notificationId ? { ...item, is_read: true } : item
      )
    );
  };

  const deleteNotification = async (notificationId: string) => {
    if (!session?.user) return;
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId)
      .eq('user_id', session?.user.id ?? '');
    if (error) {
      showError(`Notifikasi tidak dapat dihapus: ${error.message}`);
      return;
    }
    setNotifications((previous) => previous.filter((item) => item.id !== notificationId));
  };

  const handleAddTask = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newTaskTitle.trim() || !workspace || !session?.user) return;
    if (!isWorkspaceLeader) {
      showError('Hanya Admin atau Leader yang dapat membuat tugas.');
      return;
    }
    if (taskTargetType === 'personal' && !taskAssigneeId) {
      showError('Pilih anggota untuk tugas personal.');
      return;
    }
    if (
      taskTargetType === 'personal' &&
      !members.some(
        (member) => member.id === taskAssigneeId && member.leader_id === session.user.id
      )
    ) {
      showError('Pilih anggota binaan yang valid untuk tugas personal.');
      return;
    }
    setBusy(true);
    let instructionPath: string | null = null;
    let instructionUrl: string | null = null;
    let instructionName: string | null = null;
    if (taskInstructionFile) {
      instructionName = taskInstructionFile.name;
      instructionPath = `${workspace.id}/tasks/${crypto.randomUUID()}-${taskInstructionFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { error: uploadError } = await supabase.storage
        .from('task-files')
        .upload(instructionPath, taskInstructionFile);
      if (uploadError) {
        setBusy(false);
        showError(`Dokumen instruksi tidak dapat diunggah: ${uploadError.message}`);
        return;
      }
      instructionUrl = supabase.storage.from('task-files').getPublicUrl(instructionPath).data.publicUrl;
    }
    const { data, error } = await supabase
      .from('tasks')
      .insert({
        workspace_id: workspace.id,
        title: newTaskTitle.trim(),
        description: newTaskDescription.trim() || null,
        due_date: newTaskDueDate ? new Date(newTaskDueDate).toISOString() : null,
        reference_link: newTaskReferenceLink.trim() || null,
        status: 'todo',
        created_by: session.user.id,
        target_type: taskTargetType,
        assignee_id: taskTargetType === 'personal' ? taskAssigneeId : null,
        instruction_file_url: instructionUrl,
        instruction_file_name: instructionName,
      })
      .select()
      .single();
    setBusy(false);
    if (error) {
      if (instructionPath) {
        const { error: cleanupError } = await supabase.storage.from('task-files').remove([instructionPath]);
        showError(
          cleanupError
            ? `Tugas tidak dapat dibuat: ${error.message}. File instruksi juga tidak dapat dibersihkan: ${cleanupError.message}`
            : `Tugas tidak dapat dibuat: ${error.message}`
        );
      } else {
        showError(`Tugas tidak dapat dibuat: ${error.message}`);
      }
      return;
    }
    setTasks((previous) => [data as Task, ...previous]);
    setNewTaskTitle('');
    setNewTaskDescription('');
    setNewTaskDueDate('');
    setNewTaskReferenceLink('');
    setTaskInstructionFile(null);
    setTaskAssigneeId('');
    setIsTaskFormOpen(false);
    if (taskTargetType === 'personal') {
      await recordActivityNotification(
        'task_assigned',
        'Tugas baru untuk Anda',
        `Anda mendapat tugas: ${data.title}`,
        taskAssigneeId
      );
    }
  };

  const selectGlobalSearchResult = (
    tab: 'messages' | 'tasks' | 'docs' | 'calendar',
    id: string
  ) => {
    if (tab === 'docs') {
      const document = documents.find((item) => item.id === id);
      if (document) {
        setSelectedDocumentId(document.id);
        setDocumentTitle(document.title);
        setDocumentContent(document.content);
        setDocumentRevisions([]);
        setSelectedRevisionId(null);
      }
    }
    navigateToTab(tab);
    setSearch('');
  };

  const notifyTaskLeaderCompletion = async (task: Task) => {
    if (!workspace || !session?.user || isWorkspaceLeader) return;
    const memberName =
      members.find((member) => member.id === session.user.id)?.full_name || 'Anggota';
    const recipientId = profile?.leader_id || task.created_by;
    if (!recipientId || recipientId === session.user.id) return;
    await recordActivityNotification(
      'task_completed',
      'Tugas selesai',
      `${memberName} telah menyelesaikan tugas: ${task.title}`,
      recipientId
    );
  };

  const uploadTaskFile = async (task: Task, file: File, kind: 'instruction' | 'submission') => {
    if (!workspace || !session?.user) return;
    if (
      !visibleTasks.some((visibleTask) => visibleTask.id === task.id) ||
      (isMember && kind !== 'submission')
    ) {
      showError('Anda tidak memiliki izin untuk mengunggah file ini.');
      return;
    }
    setTaskUploadBusyId(task.id);
    const path = `${workspace.id}/tasks/${task.id}/${kind}-${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const { error: uploadError } = await supabase.storage.from('task-files').upload(path, file);
    if (uploadError) {
      setTaskUploadBusyId(null);
      showError(`File tugas tidak dapat diunggah: ${uploadError.message}`);
      return;
    }
    const fileUrl = supabase.storage.from('task-files').getPublicUrl(path).data.publicUrl;
    const update =
      kind === 'instruction'
        ? { instruction_file_url: fileUrl, instruction_file_name: file.name }
        : {
            submission_file_url: fileUrl,
            submission_file_name: file.name,
            ...(isMember
              ? { completed_by: session.user.id, review_status: 'pending' as const }
              : {}),
          };
    const { error: updateError } = await supabase
      .from('tasks')
      .update(update)
      .eq('id', task.id)
      .eq('created_by', activeLeaderId || '');
    setTaskUploadBusyId(null);
    if (updateError) {
      const { error: cleanupError } = await supabase.storage.from('task-files').remove([path]);
      showError(
        cleanupError
          ? `File terunggah, tetapi tugas tidak dapat diperbarui: ${updateError.message}. File sementara juga gagal dibersihkan: ${cleanupError.message}`
          : `File terunggah, tetapi tugas tidak dapat diperbarui: ${updateError.message}`
      );
      return;
    }
    const updatedTask = { ...task, ...update };
    setTasks((previous) => previous.map((item) => (item.id === task.id ? updatedTask : item)));
    if (kind === 'submission') await notifyTaskLeaderCompletion(updatedTask);
  };

  const updateTaskStatus = async (task: Task, status: Task['status']) => {
    if (!session?.user) return;
    if (!visibleTasks.some((visibleTask) => visibleTask.id === task.id)) {
      showError('Anda tidak memiliki izin untuk mengubah status tugas ini.');
      return;
    }
    const previousStatus = task.status;
    const taskUpdate =
      isMember && status === 'done'
        ? {
            status,
            completed_by: session.user.id,
            completed_at: new Date().toISOString(),
            review_status: 'pending' as const,
          }
        : { status };
    setTasks((previous) =>
      previous.map((item) => (item.id === task.id ? { ...item, ...taskUpdate } : item))
    );
    const { error } = await supabase
      .from('tasks')
      .update(taskUpdate)
      .eq('id', task.id)
      .eq('created_by', activeLeaderId || '');
    if (error) {
      setTasks((previous) =>
        previous.map((item) =>
          item.id === task.id ? task : item
        )
      );
      showError(`Status tugas tidak dapat diperbarui: ${error.message}`);
      return;
    }
    if (status === 'done' && previousStatus !== 'done') {
      await notifyTaskLeaderCompletion({ ...task, ...taskUpdate });
    }
  };

  const reviewTask = async (task: Task, decision: 'revision' | 'well_done') => {
    if (
      !isWorkspaceLeader ||
      task.status !== 'done' ||
      !visibleTasks.some((visibleTask) => visibleTask.id === task.id)
    ) {
      showError('Hanya Leader yang dapat meninjau tugas selesai.');
      return;
    }
    const noteInput =
      decision === 'revision' ? window.prompt('Catatan singkat perbaikan (opsional):') : null;
    if (decision === 'revision' && noteInput === null) return;
    const reviewNote = noteInput?.trim() || '';
    const taskUpdate =
      decision === 'revision'
        ? { status: 'in_progress' as const, review_status: 'revision' as const, review_note: reviewNote }
        : { review_status: 'well_done' as const };
    const { error } = await supabase
      .from('tasks')
      .update(taskUpdate)
      .eq('id', task.id)
      .eq('created_by', activeLeaderId || '');
    if (error) {
      showError(`Tinjauan tugas tidak dapat disimpan: ${error.message}`);
      return;
    }
    const updatedTask = { ...task, ...taskUpdate };
    setTasks((previous) =>
      previous.map((item) => (item.id === task.id ? updatedTask : item))
    );
    const recipientId = task.completed_by || task.assignee_id || undefined;
    if (decision === 'revision') {
      const notified = recipientId
        ? await recordActivityNotification(
            'task_revision',
            'Tugas perlu diperbaiki',
            `Tugas perlu diperbaiki: ${task.title}${reviewNote ? ` - ${reviewNote}` : ''}`,
            recipientId
          )
        : false;
      if (!recipientId) {
        showError('Tugas diperbarui, tetapi Member penerima notifikasi tidak dapat ditentukan.');
      } else if (notified) {
        showSuccess('Tugas dikembalikan kepada Member untuk diperbaiki.');
      }
    } else {
      const notified = recipientId
        ? await recordActivityNotification(
            'task_well_done',
            'Tugas disetujui',
            `Well Done! Tugas selesai disetujui Leader: ${task.title}`,
            recipientId
          )
        : false;
      if (!recipientId) {
        showError('Tugas diperbarui, tetapi Member penerima notifikasi tidak dapat ditentukan.');
      } else if (notified) {
        showSuccess('Tugas disetujui sebagai Well Done.');
      }
    }
  };

  const resetEventForm = () => {
    setEditingEventId(null);
    setNewEventTitle('');
    setNewEventDate('');
    setNewEventMeetingType('online');
    setNewEventLocation('');
  };

  const startEditingEvent = (event: TeamEvent) => {
    if (isMember || event.created_by !== activeLeaderId) return;
    setEditingEventId(event.id);
    setNewEventTitle(event.title);
    setNewEventDate(toDateTimeLocalValue(event.start_time));
    setNewEventMeetingType(isOnlineEvent(event) ? 'online' : 'offline');
    setNewEventLocation(event.location || '');
    setNotice('');
  };

  const handleAddEvent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!newEventTitle.trim() || !newEventDate || !workspace || !session?.user) return;
    if (!isWorkspaceLeader || isMember || !activeLeaderId) {
      showError('Member tidak memiliki izin untuk menjadwalkan atau mengubah agenda.');
      return;
    }
    if (newEventMeetingType === 'offline' && !newEventLocation.trim()) {
      showError('Tempat / Lokasi Rapat wajib diisi untuk rapat offline.');
      return;
    }
    const start = new Date(newEventDate);
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const existingEvent = events.find((item) => item.id === editingEventId);
    if (editingEventId && !existingEvent) {
      showError('Agenda yang akan diedit tidak ditemukan.');
      return;
    }
    const eventValues = {
      title: newEventTitle.trim(),
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      meeting_type: newEventMeetingType,
      location: newEventMeetingType === 'offline' ? newEventLocation.trim() : null,
      meeting_room_id:
        newEventMeetingType === 'online'
          ? existingEvent?.meeting_room_id || `teamhub-${crypto.randomUUID().slice(0, 10)}`
          : null,
    };
    const wasEditing = Boolean(editingEventId);
    setBusy(true);
    const request = editingEventId
      ? supabase
          .from('events')
          .update(eventValues)
          .eq('id', editingEventId)
          .eq('workspace_id', workspace.id)
          .eq('created_by', activeLeaderId)
          .select()
          .single()
      : supabase
          .from('events')
          .insert({ ...eventValues, workspace_id: workspace.id, created_by: session.user.id })
          .select()
          .single();
    const { data, error } = await request;
    setBusy(false);
    if (error) {
      showError(
        wasEditing
          ? `Jadwal tidak dapat diperbarui: ${error.message}`
          : `Jadwal tidak dapat dibuat: ${error.message}`
      );
      return;
    }
    const savedEvent = data as TeamEvent;
    setEvents((previous) =>
      [...previous.filter((item) => item.id !== savedEvent.id), savedEvent].sort(
        (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
      )
    );
    resetEventForm();
    if (wasEditing) {
      showSuccess('Jadwal berhasil diperbarui.');
      return;
    }
    const meetingDetails =
      newEventMeetingType === 'online'
        ? 'Rapat Online'
        : `Rapat Offline di ${newEventLocation.trim()}`;
    const notificationSaved = await recordActivityNotification(
      'event_created',
      `${meetingDetails} dijadwalkan`,
      `${savedEvent.title} — ${meetingDetails}, ${start.toLocaleString('id-ID')}.`
    );
    if (notificationSaved) showSuccess('Jadwal rapat dan notifikasi berhasil disimpan.');
  };

  const deleteEvent = async (event: TeamEvent) => {
    if (isMember || event.created_by !== activeLeaderId) {
      showError('Anda tidak memiliki izin untuk menghapus agenda ini.');
      return;
    }
    const confirmed = window.confirm(
      `Hapus agenda "${event.title}"? Tindakan ini tidak dapat dibatalkan.`
    );
    if (!confirmed || !workspace) return;
    setBusy(true);
    const { error } = await supabase
      .from('events')
      .delete()
      .eq('id', event.id)
      .eq('workspace_id', workspace.id)
      .eq('created_by', activeLeaderId || '')
      .select('id')
      .single();
    setBusy(false);
    if (error) {
      showError(`Agenda tidak dapat dihapus: ${error.message}`);
      return;
    }
    setEvents((previous) => previous.filter((item) => item.id !== event.id));
    if (editingEventId === event.id) resetEventForm();
    showSuccess('Agenda berhasil dihapus.');
  };

  const createInstantMeeting = async () => {
    if (!workspace || !session?.user) return;
    if (!isWorkspaceLeader || isMember || !activeLeaderId) {
      showError('Member tidak memiliki izin untuk membuat rapat instan.');
      return;
    }
    const start = new Date();
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    const roomId = `teamhub-${crypto.randomUUID().slice(0, 10)}`;
    setBusy(true);
    const { data, error } = await supabase
      .from('events')
      .insert({
        workspace_id: workspace.id,
        title: `Rapat instan - ${profile?.full_name || session.user.email || 'Tim'}`,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        meeting_type: 'online',
        location: null,
        meeting_room_id: roomId,
        created_by: session.user.id,
      })
      .select()
      .single();
    setBusy(false);
    if (error) {
      showError(`Rapat instan tidak dapat dibuat: ${error.message}`);
      return;
    }
    const meeting = data as TeamEvent;
    setEvents((previous) => [meeting, ...previous]);
    window.open(getMeetingLink(meeting), '_blank', 'noopener,noreferrer');
    await recordActivityNotification(
      'event_created',
      'Rapat instan dimulai',
      `${meeting.title} dimulai pada ${start.toLocaleString('id-ID')}.`
    );
  };

  const copyMeetingLink = async (event: TeamEvent) => {
    try {
      await navigator.clipboard.writeText(getMeetingLink(event));
      showSuccess('Link undangan rapat berhasil disalin.');
    } catch (error) {
      showError(
        `Tidak dapat menyalin link: ${error instanceof Error ? error.message : 'akses clipboard ditolak'}`
      );
    }
  };

  const notifyCollaborativeDocument = async (
    document: DocumentRecord
  ): Promise<string | null> => {
    if (!workspace || !session?.user || !activeLeaderId) return null;
    const recipientIds = [...teamUserIds].filter((userId) => userId !== session.user.id);
    if (recipientIds.length === 0) return null;
    const authorName =
      profile?.full_name || currentUser?.email || (isWorkspaceLeader ? 'Leader' : 'Member');
    const { error } = await supabase.from('notifications').insert(
      recipientIds.map((userId) => ({
        workspace_id: workspace.id,
        user_id: userId,
        title: 'Notulensi kolaboratif',
        content: `${authorName} menambahkan notulensi: ${document.title}`,
      }))
    );
    if (error) {
      return `Notifikasi kolaboratif gagal dikirim: ${error.message}`;
    }
    return null;
  };

  const createDocument = () => {
    setSelectedDocumentId(null);
    setIsEditingDocument(false);
    setNewDocumentTitle('');
    setNewDocumentContent('');
    setIsCreatingNote(true);
    navigateToTab('docs');
    setShowCreateMenu(false);
  };

  const applyDocumentTemplate = (template: 'meeting' | 'daily') => {
    const title = template === 'meeting' ? 'Notulensi Rapat' : 'Laporan Harian';
    const content =
      template === 'meeting'
        ? [
            'HARI / TANGGAL :',
            'TEMPAT / MEDIA :',
            'PIMPINAN RAPAT :',
            'PESERTA HADIR  :',
            '',
            '1. AGENDA PEMBAHASAN:',
            '- ',
            '',
            '2. POIN DISKUSI & MASUKAN:',
            '- ',
            '',
            '3. KEPUTUSAN & TINDAK LANJUT:',
            '- [PIC] - [Target Waktu]',
          ].join('\n')
        : [
            'TANGGAL KEGIATAN :',
            'LOKASI / BIDANG  :',
            '',
            '1. KEGIATAN YANG DILAKSANAKAN:',
            '- ',
            '',
            '2. HASIL / CAPAIAN:',
            '- ',
            '',
            '3. KENDALA & RENCANA BERIKUTNYA:',
            '- ',
          ].join('\n');

    setNewDocumentTitle(title);
    setNewDocumentContent(content);
    setIsCreatingNote(true);
    navigateToTab('docs');
  };

  const cancelCreateDocument = () => {
    setIsCreatingNote(false);
    setNewDocumentTitle('');
    setNewDocumentContent('');
  };

  const handleCreateDocument = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!workspace || !session?.user) return;
    const title = newDocumentTitle.trim();
    const content = newDocumentContent.trim();
    if (!title || !content) {
      showError('Judul dan isi notulensi wajib diisi.');
      return;
    }

    setBusy(true);
    const { data, error } = await supabase
      .from('documents')
      .insert({
        workspace_id: workspace.id,
        title,
        content,
        created_by: session.user.id,
      })
      .select()
      .single();
    if (error) {
      setBusy(false);
      showError(`Notulensi tidak dapat disimpan: ${error.message}`);
      return;
    }

    const document = data as DocumentRecord;
    setDocuments((previous) => [document, ...previous]);
    setSelectedDocumentId(document.id);
    setIsCreatingNote(false);
    setIsEditingDocument(false);
    setDocumentRevisions([]);
    setSelectedRevisionId(null);
    setDocumentTitle(document.title);
    setDocumentContent(document.content);
    setNewDocumentTitle('');
    setNewDocumentContent('');

    const { data: revision, error: revisionError } = await supabase
      .from('document_revisions')
      .insert({
        document_id: document.id,
        title: document.title,
        content: document.content,
        saved_by: session.user.id,
      })
      .select()
      .single();
    if (!revisionError && revision) {
      const savedRevision = revision as DocumentRevision;
      setDocumentRevisions([savedRevision]);
      setSelectedRevisionId(savedRevision.id);
    }

    const notificationError = await notifyCollaborativeDocument(document);
    setBusy(false);
    const saveWarnings = [
      revisionError && `snapshot riwayat gagal dibuat: ${revisionError.message}`,
      notificationError,
    ].filter(Boolean);
    if (saveWarnings.length > 0) {
      showError(`Notulensi berhasil disimpan, tetapi ${saveWarnings.join(' · ')}.`);
    } else {
      showSuccess('Notulensi berhasil disimpan.');
    }
  };

  const handleSaveDocument = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedDocument || !session?.user || !workspace) return;
    if (!canEditDocument(selectedDocument)) {
      showError('Anda tidak memiliki izin untuk mengubah notulensi ini.');
      return;
    }
    const savedTitle = documentTitle.trim() || 'Tanpa judul';
    const savedContent = documentContent;
    const updatedAt = new Date().toISOString();
    setBusy(true);
    const { data, error } = await supabase
      .from('documents')
      .update({
        title: savedTitle,
        content: savedContent,
        updated_at: updatedAt,
        updated_by: session.user.id,
      })
      .eq('id', selectedDocument.id)
      .eq('workspace_id', workspace.id)
      .eq('created_by', selectedDocument.created_by || '')
      .select()
      .single();
    if (error) {
      setBusy(false);
      showError(`Notulensi tidak dapat disimpan: ${error.message}`);
      return;
    }
    const saved = data as DocumentRecord;
    setDocuments((previous) =>
      previous.map((document) => (document.id === saved.id ? saved : document))
    );
    setDocumentTitle(saved.title);
    setDocumentContent(saved.content);
    const { data: revision, error: revisionError } = await supabase
      .from('document_revisions')
      .insert({
        document_id: saved.id,
        title: saved.title,
        content: saved.content,
        saved_by: session.user.id,
      })
      .select()
      .single();
    setBusy(false);
    if (revisionError) {
      showError(
        `Notulensi berhasil disimpan, tetapi snapshot riwayat gagal dibuat: ${revisionError.message}`
      );
      return;
    }
    if (revision) {
      const savedRevision = revision as DocumentRevision;
      setDocumentRevisions((previous) =>
        [savedRevision, ...previous].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
      );
      setSelectedRevisionId(savedRevision.id);
    }
    setIsEditingDocument(false);
    showSuccess('Notulensi berhasil disimpan.');
  };

  const printDocument = () => {
    if (!selectedDocument) return;

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      showError('Jendela cetak diblokir browser. Izinkan pop-up lalu coba lagi.');
      return;
    }

    const escapeHtml = (value: string) =>
      value.replace(/[&<>"']/g, (character) => {
        const entities: Record<string, string> = {
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#39;',
        };
        return entities[character];
      });
    const updatedAt = selectedDocument.updated_at
      ? new Date(selectedDocument.updated_at)
      : new Date();
    const authorName = profile?.full_name || session?.user.email || 'Anggota Team-Hub';

    printWindow.document.open();
    printWindow.document.write(`<!doctype html>
      <html lang="id">
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <title>${escapeHtml(documentTitle.trim() || 'Tanpa judul')} — Team-Hub</title>
          <style>
            @page { margin: 22mm 20mm; }
            * { box-sizing: border-box; }
            body {
              margin: 0;
              color: #111827;
              background: #fff;
              font-family: Arial, Helvetica, sans-serif;
              font-size: 12pt;
              line-height: 1.65;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            main { max-width: 800px; margin: 0 auto; }
            h1 {
              margin: 0 0 20px;
              font-size: 15pt;
              letter-spacing: .04em;
              text-align: center;
            }
            h2 { margin: 0 0 10px; font-size: 19pt; }
            .meta { margin: 0; color: #374151; font-size: 10pt; }
            hr { margin: 22px 0; border: 0; border-top: 1px solid #9ca3af; }
            article { white-space: pre-wrap; overflow-wrap: anywhere; }
          </style>
        </head>
        <body>
          <main>
            <h1>NOTULENSI RAPAT / CATATAN KERJA — TEAM-HUB</h1>
            <h2>${escapeHtml(documentTitle.trim() || 'Tanpa judul')}</h2>
            <p class="meta">Tanggal pembaruan: ${escapeHtml(updatedAt.toLocaleString('id-ID'))}</p>
            <p class="meta">Penyusun: ${escapeHtml(authorName)}</p>
            <hr />
            <article>${escapeHtml(documentContent)}</article>
          </main>
          <script>
            window.addEventListener('load', () => {
              window.setTimeout(() => window.print(), 150);
            });
          </script>
        </body>
      </html>`);
    printWindow.document.close();
  };

  const restoreDocumentRevision = async (revision: DocumentRevision) => {
    if (!selectedDocument || !workspace || !session?.user) return;
    if (!canEditDocument(selectedDocument)) {
      showError('Anda tidak memiliki izin untuk memulihkan versi notulensi ini.');
      return;
    }
    const updatedAt = new Date().toISOString();
    setBusy(true);
    const { data, error } = await supabase
      .from('documents')
      .update({
        title: revision.title,
        content: revision.content,
        updated_at: updatedAt,
        updated_by: session.user.id,
      })
      .eq('id', selectedDocument.id)
      .eq('workspace_id', workspace.id)
      .eq('created_by', selectedDocument.created_by || '')
      .select()
      .single();
    if (error) {
      setBusy(false);
      showError(`Versi notulensi tidak dapat dipulihkan: ${error.message}`);
      return;
    }

    const restoredDocument = data as DocumentRecord;
    setDocuments((previous) =>
      previous.map((document) =>
        document.id === restoredDocument.id ? restoredDocument : document
      )
    );
    setDocumentTitle(restoredDocument.title);
    setDocumentContent(restoredDocument.content);

    const { data: newRevision, error: revisionError } = await supabase
      .from('document_revisions')
      .insert({
        document_id: restoredDocument.id,
        title: restoredDocument.title,
        content: restoredDocument.content,
        saved_by: session.user.id,
      })
      .select()
      .single();
    setBusy(false);
    if (revisionError) {
      showError(
        `Versi berhasil dipulihkan, tetapi snapshot pemulihan gagal dibuat: ${revisionError.message}`
      );
      return;
    }
    if (newRevision) {
      const restoredRevision = newRevision as DocumentRevision;
      setDocumentRevisions((previous) => [restoredRevision, ...previous]);
      setSelectedRevisionId(restoredRevision.id);
    }
    showSuccess('Versi notulensi berhasil dipulihkan.');
  };

  const selectDocument = (document: DocumentRecord) => {
    setSelectedDocumentId(document.id);
    setIsCreatingNote(false);
    setIsEditingDocument(false);
    setDocumentRevisions([]);
    setSelectedRevisionId(null);
    setDocumentTitle(document.title);
    setDocumentContent(document.content);
  };

  const editDocument = (document: DocumentRecord) => {
    if (!canEditDocument(document)) return;
    if (selectedDocumentId !== document.id) {
      selectDocument(document);
    }
    setIsEditingDocument(true);
    focusDocumentAfterSelectRef.current = true;
  };

  const deleteDocument = async (document: DocumentRecord) => {
    if (!canEditDocument(document)) {
      showError('Anda tidak memiliki izin untuk menghapus notulensi ini.');
      return;
    }
    const confirmed = window.confirm(
      `Hapus notulensi "${document.title || 'Tanpa judul'}"? Tindakan ini tidak dapat dibatalkan.`
    );
    if (!confirmed) return;

    setBusy(true);
    const { error } = await supabase
      .from('documents')
      .delete()
      .eq('id', document.id)
      .eq('workspace_id', document.workspace_id)
      .eq('created_by', document.created_by || '');
    setBusy(false);
    if (error) {
      showError(`Notulensi tidak dapat dihapus: ${error.message}`);
      return;
    }

    setDocuments((previous) => previous.filter((item) => item.id !== document.id));
    if (selectedDocumentId === document.id) {
      setSelectedDocumentId(null);
      setIsEditingDocument(false);
      setDocumentRevisions([]);
      setSelectedRevisionId(null);
      setDocumentTitle('');
      setDocumentContent('');
    }
    showSuccess('Notulensi berhasil dihapus.');
  };

  const updatePresence = async (status: PresenceStatus) => {
    if (!session?.user) return;
    const { error } = await supabase
      .from('profiles')
      .update({ status })
      .eq('id', session.user.id);
    if (error) {
      showError(`Status profil tidak dapat diperbarui: ${error.message}`);
      return;
    }
    setProfile((previous) =>
      previous
        ? { ...previous, status }
        : {
            id: session.user.id,
            full_name: null,
            status,
            avatar_url: null,
            role: null,
            leader_id: null,
          }
    );
    showSuccess(`Status diubah menjadi ${status}.`);
  };

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!session?.user || !workspace) return;
    const nextFullName = settingsFullName.trim();
    const nextWorkspaceName = settingsWorkspaceName.trim();
    const nextAvatarUrl = settingsAvatarUrl.trim();
    if (!nextFullName || !nextWorkspaceName) {
      showError('Nama pengguna dan nama workspace tidak boleh kosong.');
      return;
    }
    if (settingsRole === 'member' && !settingsLeaderId) {
      showError('Pilih Leader pembimbing untuk akun Member.');
      return;
    }
    const profileChanged =
      nextFullName !== (profile?.full_name ?? '') ||
      nextAvatarUrl !== (profile?.avatar_url ?? '') ||
      settingsRole !== (profile?.role ?? 'member') ||
      (settingsRole === 'member' ? settingsLeaderId : null) !== (profile?.leader_id ?? null);
    if (
      nextAvatarUrl &&
      !nextAvatarUrl.startsWith('data:image/') &&
      !/^https?:\/\//i.test(nextAvatarUrl)
    ) {
      showError('URL foto harus menggunakan http:// atau https://.');
      return;
    }

    setBusy(true);
    if (profileChanged) {
      const { data: updatedProfile, error } = await supabase
        .from('profiles')
        .upsert(
          {
            id: session.user.id,
            full_name: nextFullName,
            avatar_url: nextAvatarUrl || null,
            role: settingsRole,
            leader_id: settingsRole === 'member' ? settingsLeaderId : null,
          },
          { onConflict: 'id' }
        )
        .select('id, full_name, status, avatar_url, role, leader_id')
        .single();
      if (error) {
        setBusy(false);
        showError(`Profil tidak dapat disimpan: ${error.message}`);
        return;
      }
      setMessages([]);
      setTasks([]);
      setMembers([]);
      setEvents([]);
      setDocuments([]);
      setProfile(updatedProfile as Profile);
    }

    if (nextWorkspaceName !== workspace.name) {
      const { data, error } = await supabase
        .from('workspaces')
        .update({ name: nextWorkspaceName })
        .eq('id', workspace.id)
        .select()
        .single();
      if (error) {
        setBusy(false);
        showError(`Nama workspace tidak dapat disimpan: ${error.message}`);
        return;
      }
      setWorkspace(data as Workspace);
    }

    if (profileChanged) {
      try {
        await refreshWorkspace(session.user);
      } catch (error) {
        setBusy(false);
        showError(
          `Profil tersimpan, tetapi data kelompok tidak dapat dimuat ulang: ${
            error instanceof Error ? error.message : 'terjadi kesalahan'
          }`
        );
        return;
      }
    }

    setBusy(false);
    showSuccess('Pengaturan berhasil disimpan.');
  };

  const openNewTask = () => {
    navigateToTab('tasks');
    setIsTaskFormOpen(true);
    setShowCreateMenu(false);
    window.setTimeout(() => document.getElementById('new-task-title')?.focus(), 0);
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <div className="flex items-center gap-3">
          <Sparkles className="h-5 w-5 animate-pulse text-indigo-400" />
          Memuat Team-Hub...
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
        <div className="flex flex-1 flex-col items-center justify-center p-4 py-8">
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-2xl">
            <div className="mb-2 flex items-center gap-2 text-2xl font-bold text-indigo-400">
              <img src="/logo.svg" alt="" className="h-8 w-8 rounded-lg" />
              <span>Team-Hub</span>
            </div>
            <p className="mb-6 text-sm text-slate-400">
              {isSignUp ? 'Buat akun ruang kerja baru Anda' : 'Masuk ke ruang kerja kolaborasi Anda'}
            </p>
            {authError && (
              <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">
                {authError}
              </div>
            )}
            <form onSubmit={handleAuth} className="space-y-4">
              {isSignUp && (
                <>
                  <label className="block text-xs text-slate-400">
                    Nama Lengkap
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                      placeholder="Contoh: Pak Derry"
                    />
                  </label>
                  <label className="block text-xs text-slate-400">
                    Pilih Peran
                    <select
                      value={signupRole}
                      onChange={(event) => {
                        setSignupRole(event.target.value as 'leader' | 'member');
                        setSignupLeaderId('');
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="leader">Leader</option>
                      <option value="member">Member</option>
                    </select>
                  </label>
                  {signupRole === 'member' && (
                    <label className="block text-xs text-slate-400">
                      Pilih Leader Pembimbing
                      <select
                        required
                        value={signupLeaderId}
                        onChange={(event) => setSignupLeaderId(event.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                      >
                        <option value="">Pilih Leader...</option>
                        {leaders.map((leader) => (
                          <option key={leader.id} value={leader.id}>
                            {leader.full_name}
                          </option>
                        ))}
                      </select>
                      {leaders.length === 0 && (
                        <span className="mt-1 block text-amber-300">
                          Belum ada Leader terdaftar.
                        </span>
                      )}
                    </label>
                  )}
                </>
              )}
              <label className="block text-xs text-slate-400">
                Email
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                  placeholder="nama@email.com"
                />
              </label>
              <label className="block text-xs text-slate-400">
                Password
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                  placeholder="Minimal 6 karakter"
                />
              </label>
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500"
              >
                {isSignUp ? 'Daftar Sekarang' : 'Masuk'}
              </button>
            </form>
            <button
              type="button"
              onClick={() => setIsSignUp((value) => !value)}
              className="mt-4 w-full text-xs text-slate-400 transition hover:text-indigo-300"
            >
              {isSignUp ? 'Sudah punya akun? Masuk di sini' : 'Belum punya akun? Daftar gratis'}
            </button>
          </div>
        </div>
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-800/80 px-6 py-2 text-xs text-slate-500">
          <span>© 2026 Team-Hub • Creator Aplikasi: Derry Ngamal Kulas</span>
          <span>v1.0</span>
        </footer>
      </div>
    );
  }

  const displayName = profile?.full_name || session.user.email || 'Pengguna';
  const displayRole = isWorkspaceLeader ? 'leader' : 'member';
  const mentorName = leaders.find((leader) => leader.id === profile?.leader_id)?.full_name;
  const roleBadge =
    displayRole === 'leader'
      ? '👑 Leader'
      : `👤 Member${mentorName ? ` • Leader: ${mentorName}` : ''}`;
  const avatarInitial = displayName[0]?.toUpperCase() || 'U';
  const currentStatus =
    statusOptions.find((option) => option.value === profile?.status) ?? statusOptions[0];
  const activeTabTitle =
    activeTab === 'profile'
      ? 'Profil & Pengaturan Akun'
      : navigation.find((item) => item.id === activeTab)?.label ?? 'Team-Hub';

  return (
    <div className="flex h-[100dvh] min-h-0 overflow-hidden bg-slate-950 text-slate-100">
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[min(85vw,272px)] flex-col border-r border-slate-800 bg-slate-900 transition-transform duration-200 md:static md:z-auto md:w-auto md:shrink-0 md:translate-x-0 md:transition-[width] ${
          mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
        } ${collapsed ? 'md:w-[76px]' : 'md:w-[272px]'}`}
      >
        <div className={`flex h-16 items-center ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}>
          <button
            type="button"
            onClick={() => navigateToTab('messages')}
            className="flex min-w-0 items-center gap-2.5 text-left"
            aria-label="Team-Hub beranda"
          >
            <img src="/logo.svg" alt="" className="h-8 w-8 shrink-0 rounded-lg" />
            {!collapsed && <span className="truncate text-base font-bold tracking-tight">Team-Hub</span>}
          </button>
          {!collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              className="hidden rounded-lg p-2 text-slate-500 transition hover:bg-slate-800 hover:text-slate-200 md:block"
              title="Ciutkan sidebar"
              aria-label="Ciutkan sidebar"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100 md:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-4 w-4" />
          </button>
          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="absolute left-[58px] top-5 z-20 hidden rounded-md border border-slate-700 bg-slate-800 p-1 text-slate-300 hover:bg-slate-700 md:block"
              title="Perluas sidebar"
              aria-label="Perluas sidebar"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className={`px-3 ${collapsed ? 'space-y-2' : 'space-y-3'}`}>
          {!collapsed ? (
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                ref={searchInputRef}
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari pesan, tugas, notulensi, agenda..."
                aria-label="Pencarian cepat"
                aria-expanded={search.trim().length >= 2}
                className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2 pl-9 pr-3 text-xs text-slate-200 outline-none transition placeholder:text-slate-600 focus:border-indigo-500/70"
              />
              {search.trim().length >= 2 && (
                <div className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[min(70vh,32rem)] overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-2xl">
                  {globalSearchGroups.some((group) => group.items.length > 0) ? (
                    globalSearchGroups.map(
                      (group) =>
                        group.items.length > 0 && (
                          <section key={group.label} className="mb-2 last:mb-0">
                            <h3 className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                              {group.label}
                            </h3>
                            {group.items.slice(0, 5).map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => selectGlobalSearchResult(group.tab, item.id)}
                                className="block w-full rounded-lg px-2 py-2 text-left transition hover:bg-slate-800"
                              >
                                <span className="block truncate text-xs font-medium text-slate-200">
                                  {item.title}
                                </span>
                                <span className="mt-0.5 block truncate text-[10px] text-slate-500">
                                  {item.detail}
                                </span>
                              </button>
                            ))}
                          </section>
                        )
                    )
                  ) : (
                    <p className="px-2 py-4 text-center text-xs text-slate-500">
                      Tidak ada hasil untuk “{search.trim()}”.
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="flex w-full justify-center rounded-lg p-2.5 text-slate-400 hover:bg-slate-800"
              title="Buka pencarian"
              aria-label="Buka pencarian"
            >
              <Search className="h-4 w-4" />
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowCreateMenu((value) => !value)}
              className={`flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-950/20 transition hover:bg-indigo-500 ${
                collapsed ? 'px-2' : 'px-3'
              }`}
              aria-expanded={showCreateMenu}
            >
              <Plus className="h-4 w-4 shrink-0" />
              {!collapsed && <span>Tambah +</span>}
            </button>
            {showCreateMenu && (
              <div className="absolute left-0 top-full z-30 mt-2 w-52 rounded-xl border border-slate-700 bg-slate-800 p-1.5 shadow-2xl">
                {profile?.role !== 'member' && isWorkspaceLeader && (
                  <button
                    type="button"
                    onClick={openNewTask}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-700"
                  >
                    <CheckSquare className="h-4 w-4 text-indigo-300" />
                    Buat Tugas
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void createDocument()}
                  disabled={busy}
                  className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                >
                  <FileText className="h-4 w-4 text-indigo-300" />
                  Notulensi Baru
                </button>
                {profile?.role !== 'member' && isWorkspaceLeader && (
                  <button
                    type="button"
                    onClick={() => {
                      navigateToTab('calendar');
                      setShowCreateMenu(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm text-slate-200 hover:bg-slate-700"
                  >
                    <CalendarDays className="h-4 w-4 text-indigo-300" />
                    Jadwalkan Rapat
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {!collapsed && (
          <div className="px-5 pb-2 pt-6">
            <p className="truncate text-xs font-medium text-slate-500">
              {workspace?.name || 'Ruang kerja'}
            </p>
          </div>
        )}
        <nav className="mt-2 flex-1 space-y-1 overflow-y-auto px-3 pb-3">
          {navigation.map(({ id, label, icon: Icon }) => {
            const count =
              id === 'tasks'
                ? pendingTaskCount
                : id === 'messages'
                  ? teamMessages.length
                  : id === 'meetings'
                    ? activeMeetings.length
                    : id === 'calendar'
                      ? upcomingEvents.length
                      : id === 'docs'
                        ? documents.length
                        : id === 'inbox'
                          ? unreadNotificationCount
                          : 0;
            return (
              <React.Fragment key={id}>
                <button
                  type="button"
                  onClick={() => navigateToTab(id)}
                  title={collapsed ? label : undefined}
                  className={`relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                    activeTab === id
                      ? 'bg-indigo-500/10 font-medium text-indigo-300'
                      : 'text-slate-400 hover:bg-slate-800/80 hover:text-slate-100'
                  } ${collapsed ? 'justify-center px-2' : ''}`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  {!collapsed && <span className="flex-1 text-left">{label}</span>}
                  {!collapsed && count > 0 && (
                    <span
                      className={`min-w-5 px-1.5 py-0.5 text-center text-[10px] ${
                        id === 'inbox'
                          ? 'rounded-full bg-red-500 font-semibold text-white'
                          : `rounded-md ${
                              activeTab === id
                                ? 'bg-indigo-500/15 text-indigo-200'
                                : 'bg-slate-800 text-slate-500'
                            }`
                      }`}
                    >
                      {count}
                    </span>
                  )}
                  {collapsed && count > 0 && (
                    <span
                      className={`absolute ml-5 mt-[-18px] ${
                        id === 'inbox'
                          ? 'min-w-5 rounded-full bg-red-500 px-1 py-0.5 text-center text-[10px] font-semibold leading-none text-white'
                          : 'h-2 w-2 rounded-full bg-indigo-400'
                      }`}
                    >
                      {id === 'inbox' ? count : ''}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </nav>

        {installPrompt && (
          <div className="shrink-0 px-3 pb-3">
            <button
              type="button"
              onClick={() => void installApplication()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-indigo-400/25 bg-indigo-500/10 px-3 py-2.5 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/20"
            >
              <Download className="h-4 w-4 shrink-0" />
              {!collapsed && 'Install Aplikasi'}
            </button>
          </div>
        )}

        <div className={`shrink-0 border-t border-slate-800 p-3 ${collapsed ? 'space-y-2' : 'space-y-3'}`}>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openProfilePage}
              title={collapsed ? `${displayName} · ${roleBadge}` : 'Profil dan pengaturan'}
              aria-label="Buka profil dan pengaturan"
              className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 text-left transition hover:bg-slate-800 ${
                collapsed ? 'justify-center' : ''
              }`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-indigo-400 to-violet-600 text-sm font-bold text-white">
                {profile?.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={`${displayName} avatar`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  avatarInitial
                )}
              </span>
              {!collapsed && (
                <span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-200">
                  <span className="block truncate">{displayName}</span>
                  <span className="mt-0.5 block truncate text-[10px] font-normal text-indigo-300">
                    {roleBadge}
                  </span>
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => void supabase.auth.signOut()}
              title="Keluar"
              aria-label="Keluar"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-slate-800 hover:text-red-300"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
          <div className="relative">
            <select
              value={currentStatus.value}
              onChange={(event) => void updatePresence(event.target.value as PresenceStatus)}
              aria-label="Status kehadiran"
              className="w-full cursor-pointer appearance-none rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2 pr-7 text-xs text-slate-300 outline-none hover:border-slate-700 focus:border-indigo-500"
            >
              {statusOptions.map((option) => (
                <option key={option.value} value={option.value} className="bg-slate-900">
                  {option.emoji} {option.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              onClick={() => setActiveModal('help')}
              title="Bantuan"
              aria-label="Bantuan"
              className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
            >
              <CircleHelp className="h-3.5 w-3.5 shrink-0" />
              {!collapsed && 'Bantuan'}
            </button>
          </div>
        </div>
      </aside>
      {mobileDrawerOpen && (
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          aria-label="Tutup menu navigasi"
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-sm md:hidden"
        />
      )}

      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950/90 px-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setCollapsed(false);
                setMobileDrawerOpen(true);
              }}
              aria-label="Buka menu navigasi"
              className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100 md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            {collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Perluas sidebar"
                className="hidden rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100 md:block"
              >
                <Menu className="h-4 w-4" />
              </button>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-semibold text-slate-100">
                  {activeTab === 'messages' ? 'Obrolan Tim' : activeTabTitle}
                </h1>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-500">
                {workspace?.name || 'Ruang kerja Team-Hub'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/15 bg-emerald-500/5 px-2.5 py-1 text-[10px] text-emerald-300 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              Terhubung
            </span>
            <button
              type="button"
              onClick={() => navigateToTab('inbox')}
              aria-label="Buka kotak masuk"
              className="relative rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <Bell className="h-4 w-4" />
              {unreadNotificationCount > 0 && (
                <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-red-500 px-1 py-0.5 text-center text-[10px] font-semibold leading-none text-white">
                  {unreadNotificationCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={openProfilePage}
              aria-label="Buka profil dan pengaturan"
              className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full bg-indigo-500/20 text-xs font-semibold text-indigo-200"
            >
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={`${displayName} avatar`}
                  className="h-full w-full object-cover"
                />
              ) : (
                avatarInitial
              )}
            </button>
          </div>
        </header>

        {notice && (
          <div
            className={`flex items-start justify-between gap-3 border-b px-4 py-2.5 text-xs sm:px-7 ${
              noticeIsError
                ? 'border-red-500/20 bg-red-500/5 text-red-300'
                : 'border-emerald-500/20 bg-emerald-500/5 text-emerald-300'
            }`}
            role="status"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              aria-label="Tutup notifikasi"
              className="shrink-0 opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-auto">
          {activeTab === 'dashboard' && (
            <section className="mx-auto max-w-7xl space-y-6 p-4 sm:p-8">
              <div>
                <p className="text-sm font-medium text-indigo-300">
                  {displayRole === 'leader' ? '👑 Leader' : '👤 Member'}
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-100 sm:text-3xl">
                  Selamat datang, {displayName}
                </h2>
                <p className="mt-2 text-sm text-slate-400">
                  Ringkasan aktivitas dan prioritas kerja {workspace?.name || 'tim Anda'}.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <button
                  type="button"
                  onClick={() => navigateToTab('tasks')}
                  className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-left transition hover:border-indigo-500/40 hover:bg-slate-900/80"
                >
                  <span className="text-xs text-slate-400">Tugas Aktif</span>
                  <span className="mt-2 block text-3xl font-semibold text-indigo-300">
                    {activeTaskCount}
                  </span>
                  <span className="mt-1 block text-[11px] text-slate-500">
                    To Do dan In Progress
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateToTab('history')}
                  className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-left transition hover:border-emerald-500/40 hover:bg-slate-900/80"
                >
                  <span className="text-xs text-slate-400">Tugas Selesai</span>
                  <span className="mt-2 block text-3xl font-semibold text-emerald-300">
                    {completedTaskCount}
                  </span>
                  <span className="mt-1 block text-[11px] text-slate-500">Lihat arsip History</span>
                </button>
                <div className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-4">
                  <span className="text-xs text-slate-400">Agenda Terdekat</span>
                  {upcomingAgendaEvents[0] ? (
                    <>
                      <span className="mt-2 block truncate text-sm font-semibold text-slate-100">
                        {upcomingAgendaEvents[0].title}
                      </span>
                      <span className="mt-1 block text-[11px] text-slate-400">
                        {new Date(upcomingAgendaEvents[0].start_time).toLocaleString('id-ID', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                      <span className="mt-1 block truncate text-[11px] text-slate-500">
                        {isOnlineEvent(upcomingAgendaEvents[0])
                          ? 'Rapat Online'
                          : upcomingAgendaEvents[0].location || 'Lokasi belum ditentukan'}
                      </span>
                      {isOnlineEvent(upcomingAgendaEvents[0]) && (
                        <a
                          href={getMeetingLink(upcomingAgendaEvents[0])}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-[11px] text-indigo-300 hover:text-indigo-200"
                        >
                          <Video className="h-3 w-3" />
                          Buka ruang rapat
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => navigateToTab('calendar')}
                        className="mt-2 block text-[11px] text-slate-500 hover:text-slate-300"
                      >
                        Lihat kalender
                      </button>
                    </>
                  ) : (
                    <span className="mt-3 block text-sm text-slate-500">Belum ada agenda.</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => navigateToTab('docs')}
                  className="rounded-xl border border-slate-800 bg-slate-900 p-4 text-left transition hover:border-violet-500/40 hover:bg-slate-900/80"
                >
                  <span className="text-xs text-slate-400">Total Notulensi</span>
                  <span className="mt-2 block text-3xl font-semibold text-violet-300">
                    {documents.length}
                  </span>
                  <span className="mt-1 block text-[11px] text-slate-500">Dokumen tersimpan</span>
                </button>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <section className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
                  {isWorkspaceLeader ? (
                    <>
                      <div className="mb-4 flex items-center justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-100">
                            Daftar Anggota Binaan
                          </h3>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Member yang dibimbing oleh Anda
                          </p>
                        </div>
                        <UserRound className="h-5 w-5 shrink-0 text-indigo-300" />
                      </div>
                      {supervisedMembers.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-slate-800 p-5 text-center text-xs text-slate-500">
                          Belum ada Member binaan.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {supervisedMembers.map((member) => {
                            const memberTasks = tasks.filter(
                              (task) =>
                                task.created_by === currentUser?.id &&
                                (task.completed_by === member.id ||
                                  (task.target_type === 'personal' &&
                                    task.assignee_id === member.id))
                            );
                            const memberDoneCount = memberTasks.filter(
                              (task) => task.status === 'done'
                            ).length;
                            const memberWellDoneCount = memberTasks.filter(
                              (task) => task.review_status === 'well_done'
                            ).length;
                            const memberRevisionCount = memberTasks.filter(
                              (task) => task.review_status === 'revision'
                            ).length;
                            return (
                              <article
                                key={member.id}
                                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3"
                              >
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-medium text-slate-200">
                                    {member.full_name}
                                  </p>
                                  <p className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-500">
                                    <span
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        member.status === 'Aktif bekerja'
                                          ? 'bg-emerald-400'
                                          : member.status === 'Fokus / Rapat'
                                            ? 'bg-amber-400'
                                            : 'bg-slate-500'
                                      }`}
                                    />
                                    {member.status || 'Status belum diatur'}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="rounded-md bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-300">
                                    {memberDoneCount} selesai
                                  </span>
                                  <span className="rounded-md bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-200">
                                    🌟 {memberWellDoneCount}
                                  </span>
                                  <span className="rounded-md bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">
                                    🔄 {memberRevisionCount}
                                  </span>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                      {tasksWithUpcomingDeadlines.length > 0 && (
                        <div className="mt-4 border-t border-slate-800 pt-4">
                          <h4 className="mb-2 text-xs font-medium text-slate-300">
                            Tenggat Tugas Terdekat
                          </h4>
                          <div className="space-y-2">
                            {tasksWithUpcomingDeadlines.map((task) => (
                              <button
                                key={task.id}
                                type="button"
                                onClick={() => navigateToTab('tasks')}
                                className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-left hover:border-indigo-500/30"
                              >
                                <span className="min-w-0 truncate text-xs font-medium text-slate-200">
                                  {task.title}
                                </span>
                                <span
                                  className={`shrink-0 text-[10px] ${
                                    new Date(task.due_date || 0).getTime() < currentTime
                                      ? 'text-red-300'
                                      : 'text-amber-300'
                                  }`}
                                >
                                  <Clock3 className="mr-1 inline h-3 w-3" />
                                  {new Date(task.due_date || 0).getTime() < currentTime
                                    ? '⚠️ Terlambat:'
                                    : '⏰ Tenggat:'}{' '}
                                  {formatTaskDeadline(task.due_date)}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="mb-4">
                        <h3 className="text-sm font-semibold text-slate-100">
                          Leader Pembimbing
                        </h3>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {mentorName || 'Belum ada Leader pembimbing yang ditetapkan.'}
                        </p>
                      </div>
                      <div className="mb-5 rounded-lg border border-indigo-500/20 bg-indigo-500/5 p-3">
                        <h4 className="text-xs font-semibold text-indigo-200">
                          Ringkasan Kinerja Saya
                        </h4>
                        <div className="mt-3 grid grid-cols-3 gap-2">
                          <div className="rounded-md bg-slate-950/70 p-2">
                            <p className="text-lg font-semibold text-emerald-300">
                              {memberCompletedTasks.length}
                            </p>
                            <p className="text-[10px] text-slate-500">Tugas selesai</p>
                          </div>
                          <div className="rounded-md bg-slate-950/70 p-2">
                            <p className="text-lg font-semibold text-emerald-200">
                              {memberCompletedTasks.filter(
                                (task) => task.review_status === 'well_done'
                              ).length}
                            </p>
                            <p className="text-[10px] text-slate-500">🌟 Well Done</p>
                          </div>
                          <div className="rounded-md bg-slate-950/70 p-2">
                            <p className="text-lg font-semibold text-cyan-200">
                              {memberOnTimeRate === null ? '—' : `${memberOnTimeRate}%`}
                            </p>
                            <p className="text-[10px] text-slate-500">Tepat waktu</p>
                          </div>
                        </div>
                      </div>
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h4 className="text-xs font-medium text-slate-300">Tugas Prioritas</h4>
                        <button
                          type="button"
                          onClick={() => navigateToTab('tasks')}
                          className="text-[11px] text-indigo-300 hover:text-indigo-200"
                        >
                          Lihat semua
                        </button>
                      </div>
                      {memberPriorityTasks.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-slate-800 p-5 text-center text-xs text-slate-500">
                          Tidak ada tugas prioritas saat ini.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {memberPriorityTasks.map((task) => (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => navigateToTab('tasks')}
                              className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-left hover:border-indigo-500/30"
                            >
                              <span className="min-w-0">
                                <span className="block truncate text-xs font-medium text-slate-200">
                                  {task.title}
                                </span>
                                {task.due_date && formatTaskDeadline(task.due_date) && (
                                  <span
                                    className={`mt-1 flex items-center gap-1 text-[10px] ${
                                      task.status !== 'done' &&
                                      new Date(task.due_date).getTime() < currentTime
                                        ? 'text-red-300'
                                        : 'text-amber-300'
                                    }`}
                                  >
                                    <Clock3 className="h-3 w-3" />
                                    {task.status !== 'done' &&
                                    new Date(task.due_date).getTime() < currentTime
                                      ? '⚠️ Terlambat:'
                                      : '⏰ Tenggat:'}{' '}
                                    {formatTaskDeadline(task.due_date)}
                                  </span>
                                )}
                              </span>
                              <span
                                className={`shrink-0 rounded-md px-2 py-1 text-[10px] ${
                                  task.status === 'in_progress'
                                    ? 'bg-amber-500/10 text-amber-300'
                                    : 'bg-slate-800 text-slate-400'
                                }`}
                              >
                                {task.status === 'in_progress' ? 'In Progress' : 'To Do'}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </section>

                <section className="rounded-xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">Pintasan Cepat</h3>
                      <p className="mt-1 text-[11px] text-slate-500">Aksi untuk mulai bekerja</p>
                    </div>
                    <Sparkles className="h-5 w-5 text-indigo-300" />
                  </div>
                  <div className="grid gap-2">
                    {isWorkspaceLeader && (
                      <>
                        <button
                          type="button"
                          onClick={openNewTask}
                          className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-3 text-left text-xs font-medium text-slate-200 transition hover:border-indigo-500/40 hover:bg-slate-800"
                        >
                          <CheckSquare className="h-4 w-4 text-indigo-300" />
                          + Buat Tugas
                        </button>
                        <button
                          type="button"
                          onClick={() => void createInstantMeeting()}
                          disabled={busy}
                          className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-3 text-left text-xs font-medium text-slate-200 transition hover:border-indigo-500/40 hover:bg-slate-800 disabled:opacity-50"
                        >
                          <Video className="h-4 w-4 text-indigo-300" />
                          Mulai Rapat Video
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void createDocument()}
                      disabled={busy}
                      className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-3 text-left text-xs font-medium text-slate-200 transition hover:border-indigo-500/40 hover:bg-slate-800 disabled:opacity-50"
                    >
                      <FileText className="h-4 w-4 text-indigo-300" />
                      Tulis Notulensi
                    </button>
                  </div>
                </section>
              </div>
            </section>
          )}

          {activeTab === 'messages' && (
            <section className="flex h-full min-h-[400px] flex-col">
              <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-800 px-4 py-2.5 sm:px-8">
                <span className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                  Online
                </span>
                {onlineMembers.length === 0 ? (
                  <span className="text-[11px] text-slate-500">Menunggu anggota online...</span>
                ) : (
                  onlineMembers.map((member) => (
                    <span
                      key={member.user_id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300"
                      aria-label={`${member.full_name} online`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399]" />
                      {member.full_name}
                    </span>
                  ))
                )}
              </div>
              <div className="flex-1 space-y-5 overflow-y-auto px-4 py-6 sm:px-8">
                {filteredMessages.length === 0 ? (
                  <div className="flex h-full min-h-64 flex-col items-center justify-center text-center">
                    <div className="mb-3 rounded-2xl bg-slate-900 p-4 text-slate-600">
                      <MessageSquare className="h-7 w-7" />
                    </div>
                    <p className="text-sm font-medium text-slate-300">
                      {search ? 'Tidak ada pesan yang cocok' : 'Mulai percakapan tim'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {activeChannel
                        ? 'Kirim pesan pertama untuk memulai obrolan tim.'
                        : 'Menyiapkan ruang obrolan tim...'}
                    </p>
                  </div>
                ) : (
                  filteredMessages.map((message) => {
                    const senderName =
                      messageSenderNames.get(getMessageSenderId(message)) || 'Anggota';
                    const isOwnMessage = getMessageSenderId(message) === session.user.id;
                    const readers = [...new Set(message.read_by ?? [])].map((readerId) =>
                      getHistoryPersonName(
                        readerId,
                        members,
                        leaders,
                        session.user.id,
                        profile?.full_name
                      )
                    );
                    return (
                      <article key={message.id} className="flex gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                            isOwnMessage
                              ? 'bg-indigo-500/20 text-indigo-200'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {(senderName[0] || '?').toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span className="text-sm font-medium text-slate-200">
                              {isOwnMessage
                                ? 'Anda'
                                  : senderName}
                            </span>
                            <time className="text-[10px] text-slate-600">
                              {new Date(message.created_at).toLocaleString('id-ID')}
                            </time>
                            {isOwnMessage &&
                              (readers.length > 0 ? (
                                <span className="group relative inline-flex">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReadTooltipMessageId((current) =>
                                        current === message.id ? null : message.id
                                      )
                                    }
                                    aria-label={`Dibaca oleh ${readers.join(', ')}`}
                                    className="text-cyan-400"
                                  >
                                    <CheckCheck className="h-3.5 w-3.5" />
                                  </button>
                                  <span
                                    role="tooltip"
                                    className={`pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[10px] text-slate-200 shadow-xl ${
                                      readTooltipMessageId === message.id
                                        ? 'block'
                                        : 'hidden group-hover:block group-focus-within:block'
                                    }`}
                                  >
                                    Dibaca oleh {readers.join(', ')}
                                  </span>
                                </span>
                              ) : (
                                <Check
                                  className="h-3.5 w-3.5 text-slate-500"
                                  aria-label="Pesan terkirim"
                                />
                              ))}
                          </div>
                          {message.content && (
                            <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-300">
                              {message.content}
                            </p>
                          )}
                          {message.attachment_url && message.attachment_type === 'image' && (
                            <a
                              href={message.attachment_url}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 inline-block"
                              aria-label={`Buka gambar ${message.attachment_name || 'lampiran'} ukuran penuh`}
                            >
                              <img
                                src={message.attachment_url}
                                alt={message.attachment_name || 'Lampiran gambar'}
                                className="max-h-60 max-w-full cursor-pointer rounded-xl object-cover"
                              />
                            </a>
                          )}
                          {message.attachment_url && message.attachment_type === 'file' && (
                            <a
                              href={message.attachment_url}
                              download={message.attachment_name || true}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-2 flex w-fit max-w-full items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-indigo-200 transition hover:border-indigo-500/40 hover:bg-slate-800"
                            >
                              <FileText className="h-4 w-4 shrink-0 text-indigo-300" />
                              <span className="truncate">
                                {message.attachment_name || 'Unduh lampiran'}
                              </span>
                              <Download className="h-3.5 w-3.5 shrink-0" />
                            </a>
                          )}
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
              <form onSubmit={handleSendMessage} className="border-t border-slate-800 p-4 sm:px-8">
                {typingMembers.length > 0 && (
                  <div
                    className="mx-auto mb-2 flex max-w-5xl items-center gap-2 px-2 text-[11px] text-slate-400"
                    aria-live="polite"
                  >
                    <span>
                      {typingMembers.length === 1
                        ? `${typingMembers[0].full_name} sedang mengetik`
                        : 'Beberapa orang sedang mengetik'}
                    </span>
                    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                      <span className="h-1 w-1 animate-bounce rounded-full bg-indigo-300 [animation-delay:-0.3s]" />
                      <span className="h-1 w-1 animate-bounce rounded-full bg-indigo-300 [animation-delay:-0.15s]" />
                      <span className="h-1 w-1 animate-bounce rounded-full bg-indigo-300" />
                    </span>
                  </div>
                )}
                <div className="mx-auto flex max-w-5xl items-end gap-3 rounded-xl border border-slate-800 bg-slate-900 p-2 focus-within:border-slate-700">
                  <button
                    type="button"
                    onClick={() => chatAttachmentInputRef.current?.click()}
                    disabled={!activeChannel || chatAttachmentBusy}
                    aria-label="Lampirkan foto atau dokumen"
                    title="Lampirkan foto atau dokumen"
                    className="mb-0.5 rounded-lg p-2.5 text-slate-400 transition hover:bg-slate-800 hover:text-indigo-300 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>
                  <input
                    ref={chatAttachmentInputRef}
                    type="file"
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                    onChange={(event) => void handleChatAttachment(event)}
                    disabled={!activeChannel || chatAttachmentBusy}
                    className="hidden"
                    aria-label="Pilih foto atau dokumen untuk dilampirkan"
                  />
                  <textarea
                    value={newMessage}
                    onChange={(event) => {
                      const value = event.target.value;
                      setNewMessage(value);
                      if (value.trim()) {
                        trackTypingStatus(true);
                        typingTimeoutRef.current = window.setTimeout(
                          () => trackTypingStatus(false),
                          2000
                        );
                      } else {
                        trackTypingStatus(false);
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault();
                        event.currentTarget.form?.requestSubmit();
                      }
                    }}
                    rows={2}
                    aria-label="Tulis pesan"
                    placeholder="Tulis pesan untuk tim..."
                    className="max-h-36 min-h-12 flex-1 resize-y bg-transparent px-2 py-1.5 text-sm text-slate-200 outline-none placeholder:text-slate-600"
                    disabled={!activeChannel || chatAttachmentBusy}
                  />
                  <button
                    type="submit"
                    disabled={!newMessage.trim() || !activeChannel || chatAttachmentBusy}
                    aria-label="Kirim pesan"
                    className="mb-0.5 rounded-lg bg-indigo-600 p-2.5 text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-2 text-center text-[10px] text-slate-600">
                  {chatAttachmentBusy
                    ? 'Mengunggah lampiran...'
                    : 'Enter untuk mengirim · Shift + Enter untuk baris baru'}
                </p>
              </form>
            </section>
          )}

          {activeTab === 'meetings' && (
            <section className="mx-auto max-w-5xl space-y-7 p-5 sm:p-8">
              <div className="relative overflow-hidden rounded-2xl border border-indigo-500/20 bg-gradient-to-br from-indigo-950/70 via-slate-900 to-slate-900 p-6 sm:p-9">
                <div className="relative z-10 max-w-xl">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
                    <Video className="h-5 w-5" />
                  </div>
                  <h2 className="text-xl font-semibold text-white">Ruang rapat tim, siap dipakai</h2>
                  <p className="mt-2 max-w-md text-sm leading-6 text-slate-400">
                    Buat ruang Jitsi instan atau bergabung kembali ke rapat yang sedang berlangsung.
                  </p>
                  {isWorkspaceLeader && (
                    <button
                      type="button"
                      onClick={() => void createInstantMeeting()}
                      disabled={busy || !workspace}
                      className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-400 disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" />
                      Mulai rapat instan
                    </button>
                  )}
                </div>
                <Video className="absolute -bottom-8 -right-4 h-48 w-48 text-indigo-400/[0.06]" />
              </div>
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-200">Sedang berlangsung</h2>
                    <p className="mt-1 text-xs text-slate-500">Rapat aktif dalam ruang kerja</p>
                  </div>
                  {activeMeetings.length > 0 && (
                    <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] text-emerald-300">
                      {activeMeetings.length} aktif
                    </span>
                  )}
                </div>
                {activeMeetings.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-xs text-slate-500">
                    Belum ada rapat yang sedang berlangsung.
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {activeMeetings.map((meeting) => (
                      <article
                        key={meeting.id}
                        className="rounded-xl border border-emerald-500/20 bg-slate-900 p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-slate-100">{meeting.title}</p>
                            <p className="mt-1 flex items-center gap-1.5 text-xs text-emerald-300">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                              Berlangsung sekarang
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void copyMeetingLink(meeting)}
                            title="Salin link undangan"
                            aria-label="Salin link undangan"
                            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                        </div>
                        <div className="mt-4 flex gap-2">
                          <a
                            href={getMeetingLink(meeting)}
                            target="_blank"
                            rel="noreferrer"
                            className="flex-1 rounded-lg bg-indigo-600 px-3 py-2 text-center text-xs font-medium text-white hover:bg-indigo-500"
                          >
                            Gabung rapat
                          </a>
                          <button
                            type="button"
                            onClick={() => void copyMeetingLink(meeting)}
                            className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
                          >
                            Salin link
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
              <div>
                <h2 className="mb-3 text-sm font-semibold text-slate-200">Rapat terjadwal</h2>
                <div className="space-y-2">
                  {upcomingEvents
                    .filter(isOnlineEvent)
                    .filter(
                      (event) =>
                        !activeMeetings.some((activeMeeting) => activeMeeting.id === event.id)
                    ).length === 0 ? (
                    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-5 text-xs text-slate-500">
                      Belum ada rapat terjadwal berikutnya.
                    </div>
                  ) : (
                    upcomingEvents
                      .filter(isOnlineEvent)
                      .filter(
                        (event) =>
                          !activeMeetings.some((activeMeeting) => activeMeeting.id === event.id)
                      )
                      .map((meeting) => (
                        <div
                          key={meeting.id}
                          className="flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900 p-4"
                        >
                          <div>
                            <p className="text-sm font-medium text-slate-200">{meeting.title}</p>
                            <p className="mt-1 text-xs text-slate-500">
                              {new Date(meeting.start_time).toLocaleString('id-ID', {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void copyMeetingLink(meeting)}
                            className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
                          >
                            Salin undangan
                          </button>
                        </div>
                      ))
                  )}
                </div>
              </div>
            </section>
          )}

          {activeTab === 'calendar' && (
            <section className="mx-auto max-w-5xl p-5 sm:p-8">
              <div className="mb-6 flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">Agenda ruang kerja</h2>
                  <p className="mt-1 text-xs text-slate-500">Jadwal rapat dan acara tim</p>
                </div>
              </div>
              {profile?.role !== 'member' && isWorkspaceLeader && (
                <form
                  onSubmit={handleAddEvent}
                  className="mb-7 grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:grid-cols-2"
                >
                <input
                  value={newEventTitle}
                  onChange={(event) => setNewEventTitle(event.target.value)}
                  aria-label="Nama rapat"
                  placeholder="Nama rapat atau acara"
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-slate-200 outline-none focus:border-indigo-500"
                />
                <input
                  type="datetime-local"
                  value={newEventDate}
                  onChange={(event) => setNewEventDate(event.target.value)}
                  aria-label="Waktu rapat"
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-indigo-500"
                />
                <select
                  value={newEventMeetingType}
                  onChange={(event) =>
                    setNewEventMeetingType(
                      event.target.value === 'offline' ? 'offline' : 'online'
                    )
                  }
                  aria-label="Tipe rapat"
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-slate-300 outline-none focus:border-indigo-500"
                >
                  <option value="online">Rapat Online</option>
                  <option value="offline">Rapat Offline / Tatap Muka</option>
                </select>
                {newEventMeetingType === 'offline' && (
                  <label className="block text-xs text-slate-400">
                    Tempat / Lokasi Rapat
                    <input
                      value={newEventLocation}
                      onChange={(event) => setNewEventLocation(event.target.value)}
                      aria-label="Tempat / Lokasi Rapat"
                      placeholder="Contoh: Aula Kantor"
                      required
                      className="mt-1 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-slate-200 outline-none focus:border-indigo-500"
                    />
                  </label>
                )}
                <div className="flex justify-end gap-2 sm:col-span-2">
                  {editingEventId && (
                    <button
                      type="button"
                      onClick={resetEventForm}
                      disabled={busy}
                      className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                    >
                      Batal
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={
                      busy ||
                      !newEventTitle.trim() ||
                      !newEventDate ||
                      (newEventMeetingType === 'offline' && !newEventLocation.trim())
                    }
                    className="flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {editingEventId ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Plus className="h-4 w-4" />
                    )}
                    {editingEventId ? 'Simpan Perubahan' : 'Jadwalkan'}
                  </button>
                </div>
                </form>
              )}
              <div className="space-y-3">
                {upcomingEvents.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-800 py-16 text-center">
                    <CalendarDays className="mx-auto mb-3 h-8 w-8 text-slate-700" />
                    <p className="text-sm text-slate-400">Belum ada agenda mendatang.</p>
                    <p className="mt-1 text-xs text-slate-600">Jadwalkan rapat untuk memulainya.</p>
                  </div>
                ) : (
                  upcomingEvents.map((event) => (
                    <article
                      key={event.id}
                      className="flex flex-col items-start gap-4 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:flex-row"
                    >
                      <div className="rounded-lg bg-indigo-500/10 p-2.5 text-indigo-300">
                        {event.meeting_type === 'offline' ? (
                          <MapPin className="h-5 w-5" />
                        ) : isOnlineEvent(event) ? (
                          <Video className="h-5 w-5" />
                        ) : (
                          <CalendarDays className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-medium text-slate-100">{event.title}</h3>
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                          <Clock3 className="h-3.5 w-3.5" />
                          {new Date(event.start_time).toLocaleString('id-ID', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </p>
                        {isOnlineEvent(event) && (
                          <p className="mt-2 text-[11px] text-slate-400">Rapat Video Online</p>
                        )}
                        {event.meeting_type === 'offline' && (
                          <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-300">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            Tempat: {event.location || 'Belum ditentukan'}
                          </p>
                        )}
                      </div>
                      <div className="flex w-full shrink-0 items-center justify-end gap-2 sm:w-auto">
                        {isOnlineEvent(event) ? (
                          <a
                            href={getMeetingLink(event)}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 hover:bg-slate-800"
                          >
                            Gabung
                          </a>
                        ) : event.meeting_type === 'offline' ? (
                          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] font-medium text-amber-200">
                            Tatap Muka / Offline
                          </span>
                        ) : null}
                        {profile?.role !== 'member' && isWorkspaceLeader && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditingEvent(event)}
                              disabled={busy}
                              title="Edit agenda"
                              aria-label={`Edit agenda ${event.title}`}
                              className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-indigo-300 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteEvent(event)}
                              disabled={busy}
                              title="Hapus agenda"
                              aria-label={`Hapus agenda ${event.title}`}
                              className="rounded-lg p-2 text-red-400 transition hover:bg-red-500/10 hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </article>
                  ))
                )}
              </div>
            </section>
          )}

          {activeTab === 'tasks' && (
            <section className="mx-auto max-w-7xl p-5 sm:p-8">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">Papan tugas</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {pendingTaskCount} tugas aktif · Pindahkan kartu untuk memperbarui status
                  </p>
                </div>
                {isWorkspaceLeader && (
                  <button
                    type="button"
                    onClick={() => setIsTaskFormOpen((isOpen) => !isOpen)}
                    aria-expanded={isTaskFormOpen}
                    aria-controls="task-create-form"
                    className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500"
                  >
                    + Tugas Baru
                  </button>
                )}
              </div>
              {isWorkspaceLeader && (
                  <form
                    id="task-create-form"
                    hidden={!isTaskFormOpen}
                    onSubmit={handleAddTask}
                    className="w-full space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:p-5"
                  >
                    <label className="block text-xs font-medium text-slate-300">
                      Judul Tugas
                      <input
                        id="new-task-title"
                        required
                        value={newTaskTitle}
                        onChange={(event) => setNewTaskTitle(event.target.value)}
                        placeholder="Contoh: Siapkan laporan mingguan"
                        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                      />
                    </label>
                    <label className="block text-xs font-medium text-slate-300">
                      Perintah / Instruksi Tugas
                      <textarea
                        value={newTaskDescription}
                        onChange={(event) => setNewTaskDescription(event.target.value)}
                        rows={4}
                        placeholder="Tuliskan detail arahan pekerjaan..."
                        className="mt-1.5 w-full resize-y rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                      />
                    </label>
                    <label className="block text-xs font-medium text-slate-300">
                      Tenggat Waktu (Deadline) · Opsional
                      <input
                        type="datetime-local"
                        value={newTaskDueDate}
                        onChange={(event) => setNewTaskDueDate(event.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                      />
                    </label>
                    <label className="block text-xs font-medium text-slate-300">
                      Link Situs Referensi (Opsional)
                      <input
                        type="url"
                        value={newTaskReferenceLink}
                        onChange={(event) => setNewTaskReferenceLink(event.target.value)}
                        placeholder="https://contoh.com"
                        className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                      />
                    </label>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block text-xs font-medium text-slate-300">
                        Target Penerima
                        <select
                          value={taskTargetType}
                          onChange={(event) => {
                            setTaskTargetType(event.target.value as 'team' | 'personal');
                            setTaskAssigneeId('');
                          }}
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                        >
                          <option value="team">Seluruh Member Binaan Saya</option>
                          <option value="personal">Member Tertentu (@Nama)</option>
                        </select>
                      </label>
                      {taskTargetType === 'personal' && (
                        <label className="block text-xs font-medium text-slate-300">
                          Pilih Member
                          <select
                            value={taskAssigneeId}
                            onChange={(event) => setTaskAssigneeId(event.target.value)}
                            required
                            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                          >
                            <option value="">Pilih Member binaan...</option>
                            {members
                              .filter(
                                (member) =>
                                  member.leader_id === currentUser?.id &&
                                  member.role.toLowerCase() !== 'leader'
                              )
                              .map((member) => (
                                <option key={member.id} value={member.id}>
                                  @{member.full_name}
                                </option>
                              ))}
                          </select>
                        </label>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-slate-300 transition hover:border-indigo-500/60">
                        <FileUp className="h-4 w-4 text-indigo-300" />
                        {taskInstructionFile?.name || 'Upload File Tugas (Opsional)'}
                        <input
                          type="file"
                          onChange={(event) => {
                            setTaskInstructionFile(event.currentTarget.files?.[0] ?? null);
                            event.currentTarget.value = '';
                          }}
                          className="hidden"
                          aria-label="Upload file instruksi tugas"
                        />
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsTaskFormOpen(false)}
                          className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={
                            busy ||
                            !newTaskTitle.trim() ||
                            (taskTargetType === 'personal' && !taskAssigneeId)
                          }
                          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium hover:bg-indigo-500 disabled:opacity-50"
                        >
                          <Plus className="h-4 w-4" />
                          Beri Tugas
                        </button>
                      </div>
                    </div>
                  </form>
              )}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {taskColumns.map((column) => {
                  const columnTasks = filteredTasks.filter((task) => task.status === column.status);
                  return (
                    <div
                      key={column.status}
                      className="min-h-64 rounded-xl border border-slate-800 bg-slate-900/50 p-3"
                    >
                      <div className="mb-3 flex items-center justify-between px-1">
                        <div className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${column.color}`} />
                          <h3 className="text-xs font-semibold text-slate-300">{column.label}</h3>
                          <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-500">
                            {columnTasks.length}
                          </span>
                        </div>
                        <MoreHorizontal className="h-4 w-4 text-slate-600" />
                      </div>
                      <div className="space-y-2">
                        {columnTasks.length === 0 ? (
                          <div className="rounded-lg border border-dashed border-slate-800/80 p-5 text-center text-[11px] text-slate-600">
                            Belum ada tugas
                          </div>
                        ) : (
                          columnTasks.map((task) => (
                            <article
                              key={task.id}
                              className="rounded-lg border border-slate-800 bg-slate-900 p-3.5 shadow-sm"
                            >
                              <p
                                className={`text-sm leading-5 ${
                                  task.status === 'done'
                                    ? 'text-slate-500 line-through'
                                    : 'text-slate-200'
                                }`}
                              >
                                {task.title}
                              </p>
                              <p className="mt-2 inline-flex rounded-md bg-indigo-500/10 px-2 py-1 text-[10px] text-indigo-200">
                                {task.target_type === 'personal'
                                  ? `👤 Khusus: ${members.find((member) => member.id === task.assignee_id)?.full_name || 'Member'}`
                                  : '👥 Seluruh Tim Binaan'}
                              </p>
                              {task.description && (
                                <p className="mt-3 whitespace-pre-wrap text-xs leading-5 text-slate-300">
                                  {task.description}
                                </p>
                              )}
                              {task.review_status === 'well_done' && (
                                <p className="mt-3 inline-flex rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-300">
                                  🌟 Well Done — Disetujui Leader
                                </p>
                              )}
                              {isMember &&
                                task.status === 'in_progress' &&
                                task.review_status === 'revision' && (
                                  <div className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                                    <p className="font-semibold">🔄 Perlu Perbaikan</p>
                                    {task.review_note && (
                                      <p className="mt-1 whitespace-pre-wrap leading-5 text-amber-100/90">
                                        {task.review_note}
                                      </p>
                                    )}
                                  </div>
                                )}
                              {isWorkspaceLeader && task.status === 'done' && (
                                <p className="mt-3 text-xs font-medium text-emerald-200">
                                  ✅ Diselesaikan oleh:{' '}
                                  {getHistoryPersonName(
                                    task.completed_by || task.assignee_id || undefined,
                                    members,
                                    leaders,
                                    currentUser?.id,
                                    profile?.full_name
                                  )}
                                </p>
                              )}
                              {task.due_date && formatTaskDeadline(task.due_date) && (
                                <p
                                  className={`mt-3 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] ${
                                    task.status !== 'done' &&
                                    new Date(task.due_date).getTime() < currentTime
                                      ? 'bg-red-500/10 text-red-300'
                                      : 'bg-amber-500/10 text-amber-200'
                                  }`}
                                >
                                  <Clock3 className="h-3 w-3" />
                                  {task.status !== 'done' &&
                                  new Date(task.due_date).getTime() < currentTime
                                    ? '⚠️ Terlambat:'
                                    : '⏰ Tenggat:'}{' '}
                                  {formatTaskDeadline(task.due_date)}
                                </p>
                              )}
                              {task.reference_link && (
                                <a
                                  href={task.reference_link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-3 flex w-fit items-center gap-1.5 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1.5 text-[11px] text-indigo-200 hover:bg-indigo-500/20"
                                >
                                  🔗 Buka Link Tugas
                                </a>
                              )}
                              {task.instruction_file_url && (
                                <a
                                  href={task.instruction_file_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="mt-2 flex w-fit items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-[11px] text-indigo-300 hover:bg-slate-800"
                                >
                                  <Download className="h-3.5 w-3.5" />
                                  📄 Unduh Dokumen Tugas
                                </a>
                              )}
                              {task.submission_file_url && (
                                <a
                                  href={task.submission_file_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  download={task.submission_file_name || true}
                                  className="mt-2 flex w-fit items-center gap-1.5 rounded-md border border-emerald-500/30 px-2.5 py-1.5 text-[11px] text-emerald-300 hover:bg-emerald-500/10"
                                >
                                  ✅ Unduh Hasil Kerja
                                  {task.submission_file_name ? ` · ${task.submission_file_name}` : ''}
                                </a>
                              )}
                              <div className="mt-4 flex items-center justify-between">
                                <span className="flex items-center gap-1 text-[10px] text-slate-600">
                                  <UserRound className="h-3 w-3" />
                                  {task.created_by === session?.user.id
                                    ? 'Dibuat Anda'
                                    : task.target_type === 'personal'
                                      ? 'Tugas personal'
                                      : 'Tim'}
                                </span>
                                {!(isWorkspaceLeader && task.status === 'done') && (
                                  <select
                                    value={task.status}
                                    onChange={(event) =>
                                      void updateTaskStatus(
                                        task,
                                        event.target.value as Task['status']
                                      )
                                    }
                                    aria-label={`Ubah status tugas ${task.title}`}
                                    className="max-w-32 rounded-md border border-slate-800 bg-slate-950 px-2 py-1 text-[10px] text-slate-400 outline-none focus:border-indigo-500"
                                  >
                                    {taskColumns.map((status) => (
                                      <option key={status.status} value={status.status}>
                                        {status.label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                              {!(isWorkspaceLeader && task.status === 'done') && (
                                <label className="mt-3 flex w-fit cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-[11px] text-slate-300 transition hover:border-indigo-500/50 hover:text-indigo-300">
                                  <Upload className="h-3.5 w-3.5" />
                                  {taskUploadBusyId === task.id ? 'Mengunggah...' : '📤 Upload Hasil Kerja'}
                                  <input
                                    type="file"
                                    disabled={taskUploadBusyId === task.id}
                                    onChange={(event) => {
                                      const file = event.currentTarget.files?.[0];
                                      event.currentTarget.value = '';
                                      if (file) void uploadTaskFile(task, file, 'submission');
                                    }}
                                    className="hidden"
                                    aria-label={`Upload hasil tugas ${task.title}`}
                                  />
                                </label>
                              )}
                              {isWorkspaceLeader &&
                                task.status === 'done' &&
                                task.review_status !== 'well_done' && (
                                  <div className="mt-3 flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => void reviewTask(task, 'revision')}
                                      className="flex-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/20"
                                    >
                                      🔄 Perbaikan
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void reviewTask(task, 'well_done')}
                                      className="flex-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/20"
                                    >
                                      🌟 Well Done
                                    </button>
                                  </div>
                                )}
                            </article>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {activeTab === 'docs' && (
            <section className="mx-auto w-full max-w-6xl p-4 sm:p-8">
              <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold text-slate-100">Notulensi</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Riwayat catatan kolaboratif tim
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => (isCreatingNote ? cancelCreateDocument() : createDocument())}
                  aria-expanded={isCreatingNote}
                  aria-controls="new-note-form"
                  className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500"
                >
                  <Plus className="h-4 w-4" />
                  + Notulensi Baru
                </button>
              </header>

              {isCreatingNote && (
                <form
                  id="new-note-form"
                  onSubmit={handleCreateDocument}
                  className="mb-8 space-y-4 rounded-xl border border-indigo-500/20 bg-slate-900 p-4 sm:p-6"
                >
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => applyDocumentTemplate('meeting')}
                      disabled={busy}
                      className="rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-3 py-2 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-500/20 disabled:opacity-50"
                    >
                      📋 Template Notulensi Rapat
                    </button>
                    <button
                      type="button"
                      onClick={() => applyDocumentTemplate('daily')}
                      disabled={busy}
                      className="rounded-lg border border-violet-500/25 bg-violet-500/10 px-3 py-2 text-[11px] font-medium text-violet-200 transition hover:bg-violet-500/20 disabled:opacity-50"
                    >
                      📝 Template Laporan Harian
                    </button>
                  </div>
                  <label className="block text-xs font-medium text-slate-300">
                    Judul Notulensi
                    <input
                      required
                      value={newDocumentTitle}
                      onChange={(event) => setNewDocumentTitle(event.target.value)}
                      aria-label="Judul Notulensi"
                      placeholder="Masukkan judul notulensi"
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-300">
                    Isi Notulensi
                    <textarea
                      required
                      value={newDocumentContent}
                      onChange={(event) => setNewDocumentContent(event.target.value)}
                      aria-label="Isi notulensi"
                      rows={10}
                      placeholder="Tuliskan isi notulensi..."
                      className="mt-1.5 w-full resize-y rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm leading-6 text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </label>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={cancelCreateDocument}
                      disabled={busy}
                      className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      {busy ? 'Menyimpan...' : 'Simpan Notulensi'}
                    </button>
                  </div>
                </form>
              )}

              {selectedDocument ? (
                <article className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 p-4 sm:p-6">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDocumentId(null);
                          setIsEditingDocument(false);
                        }}
                        className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        ← Kembali ke Daftar
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={printDocument}
                        className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-slate-800"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        🖨️ Cetak / PDF
                      </button>
                      {canEditDocument(selectedDocument) && !isEditingDocument && (
                        <>
                          <button
                            type="button"
                            onClick={() => editDocument(selectedDocument)}
                            className="flex items-center gap-1.5 rounded-lg border border-indigo-500/30 px-3 py-2 text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/10"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteDocument(selectedDocument)}
                            disabled={busy}
                            className="flex items-center gap-1.5 rounded-lg border border-red-500/30 px-3 py-2 text-xs font-medium text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {isEditingDocument ? (
                    <form onSubmit={handleSaveDocument} className="space-y-4 p-4 sm:p-6">
                      <label className="block text-xs font-medium text-slate-300">
                        Judul Notulensi
                        <input
                          required
                          value={documentTitle}
                          onChange={(event) => setDocumentTitle(event.target.value)}
                          ref={documentTitleInputRef}
                          aria-label="Judul notulensi"
                          className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                        />
                      </label>
                      <label className="block text-xs font-medium text-slate-300">
                        Isi Notulensi
                        <textarea
                          required
                          value={documentContent}
                          onChange={(event) => setDocumentContent(event.target.value)}
                          ref={documentContentInputRef}
                          aria-label="Isi notulensi"
                          rows={14}
                          className="mt-1.5 w-full resize-y rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm leading-6 text-slate-100 outline-none focus:border-indigo-500"
                        />
                      </label>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setDocumentTitle(selectedDocument.title);
                            setDocumentContent(selectedDocument.content);
                            setIsEditingDocument(false);
                          }}
                          disabled={busy}
                          className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          disabled={busy}
                          className="flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
                        >
                          <Check className="h-4 w-4" />
                          Simpan
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="p-4 sm:p-6">
                      <h3 className="text-lg font-semibold text-slate-100">
                        {selectedDocument.title || 'Tanpa judul'}
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        ✍️ Dibuat oleh:{' '}
                        {getHistoryPersonName(
                          selectedDocument.created_by,
                          members,
                          leaders,
                          currentUser?.id,
                          profile?.full_name
                        )}
                        {' · '}
                        {selectedDocument.created_at || selectedDocument.updated_at
                          ? new Date(
                              selectedDocument.created_at || selectedDocument.updated_at!
                            ).toLocaleString('id-ID', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })
                          : 'Tanggal tidak tersedia'}
                      </p>
                      <pre className="mt-6 min-h-48 whitespace-pre-wrap break-words font-sans text-sm leading-7 text-slate-300">
                        {selectedDocument.content}
                      </pre>
                    </div>
                  )}
                  <section className="border-t border-slate-800 bg-slate-950/40 p-4 sm:p-6">
                    <div className="mb-4 flex items-center gap-2">
                      <History className="h-4 w-4 text-indigo-300" />
                      <div>
                        <h3 className="text-sm font-semibold text-slate-200">
                          Riwayat Catatan (Versi Tersimpan)
                        </h3>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Snapshot tersimpan setiap kali notulensi disimpan atau dipulihkan.
                        </p>
                      </div>
                    </div>
                    {documentRevisions.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-slate-800 p-5 text-center text-xs text-slate-500">
                        Belum ada versi tersimpan untuk notulensi ini.
                      </div>
                    ) : (
                      <div className="grid gap-4 lg:grid-cols-[minmax(190px,0.7fr)_minmax(0,1.3fr)]">
                        <div className="max-h-72 space-y-1 overflow-y-auto rounded-lg border border-slate-800 bg-slate-900/70 p-2">
                          {documentRevisions.map((revision) => (
                            <button
                              type="button"
                              key={revision.id}
                              onClick={() => setSelectedRevisionId(revision.id)}
                              className={`w-full rounded-md px-3 py-2.5 text-left transition ${
                                selectedRevisionId === revision.id
                                  ? 'bg-indigo-500/10 text-indigo-200'
                                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                              }`}
                            >
                              <span className="block truncate text-xs font-medium">
                                {revision.title || 'Tanpa judul'}
                              </span>
                              <time className="mt-1 block text-[10px] text-slate-600">
                                {new Date(revision.created_at).toLocaleString('id-ID', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })}
                              </time>
                            </button>
                          ))}
                        </div>
                        {selectedRevision ? (
                          <div className="flex min-w-0 flex-col rounded-lg border border-slate-800 bg-slate-900 p-4">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-slate-200">
                                  {selectedRevision.title || 'Tanpa judul'}
                                </p>
                                <time className="mt-1 block text-[10px] text-slate-500">
                                  Disimpan{' '}
                                  {new Date(selectedRevision.created_at).toLocaleString('id-ID', {
                                    dateStyle: 'medium',
                                    timeStyle: 'short',
                                  })}
                                </time>
                              </div>
                              {canEditDocument(selectedDocument) && (
                                <button
                                  type="button"
                                  onClick={() => void restoreDocumentRevision(selectedRevision)}
                                  disabled={busy}
                                  className="flex shrink-0 items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Pulihkan Versi Ini
                                </button>
                              )}
                            </div>
                            <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words font-sans text-xs leading-5 text-slate-400">
                              {selectedRevision.content || 'Versi ini tidak berisi catatan.'}
                            </pre>
                          </div>
                        ) : (
                          <div className="flex items-center justify-center rounded-lg border border-dashed border-slate-800 p-6 text-xs text-slate-500">
                            Pilih versi untuk melihat pratinjau isinya.
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                </article>
              ) : (
                <section>
                  <div className="mb-4 flex items-center gap-2">
                    <History className="h-4 w-4 text-indigo-300" />
                    <h3 className="text-sm font-semibold text-slate-200">Riwayat Notulensi</h3>
                  </div>
                  {filteredDocuments.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center text-sm text-slate-500">
                      Belum ada notulensi untuk ditampilkan.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredDocuments.map((document) => (
                        <button
                          type="button"
                          key={document.id}
                          onClick={() => selectDocument(document)}
                          className="flex w-full items-start gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 text-left transition hover:border-indigo-500/40 hover:bg-slate-900/80 sm:items-center sm:p-5"
                        >
                          <span className="mt-0.5 rounded-lg bg-indigo-500/10 p-2 text-indigo-300 sm:mt-0">
                            <FileText className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold text-slate-100">
                              {document.title || 'Tanpa judul'}
                            </span>
                            <span className="mt-1 block text-xs text-slate-400">
                              ✍️ Dibuat oleh:{' '}
                              {getHistoryPersonName(
                                document.created_by,
                                members,
                                leaders,
                                currentUser?.id,
                                profile?.full_name
                              )}
                            </span>
                          </span>
                          <time className="shrink-0 text-[11px] text-slate-500">
                            {document.created_at || document.updated_at
                              ? new Date(
                                  document.created_at || document.updated_at!
                                ).toLocaleString('id-ID', {
                                  dateStyle: 'medium',
                                  timeStyle: 'short',
                                })
                              : 'Tanggal tidak tersedia'}
                          </time>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </section>
          )}

          {activeTab === 'history' && (
            <section className="mx-auto max-w-6xl p-5 sm:p-8">
              <div className="mb-6">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-indigo-500/10 p-2.5 text-indigo-300">
                    <History className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold">History Tim</h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Arsip tugas, dokumen hasil, dan riwayat rapat workspace.
                    </p>
                  </div>
                </div>
              </div>
              <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'all', label: 'Semua Aktivitas' },
                    { id: 'tasks', label: 'Tugas Selesai & Dokumen' },
                    { id: 'meetings', label: 'Riwayat Rapat' },
                  ].map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setHistoryFilter(filter.id as HistoryFilter)}
                      className={`rounded-lg px-3 py-2 text-xs font-medium transition ${
                        historyFilter === filter.id
                          ? 'bg-indigo-500/15 text-indigo-200'
                          : 'border border-slate-800 text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                      }`}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
                  <label className="relative block min-w-0 flex-1 sm:w-64">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                    <input
                      type="search"
                      value={historySearch}
                      onChange={(event) => setHistorySearch(event.target.value)}
                      aria-label="Cari history berdasarkan judul atau nama anggota"
                      placeholder="Cari judul atau nama anggota..."
                      className="w-full rounded-lg border border-slate-800 bg-slate-900 py-2.5 pl-9 pr-3 text-xs text-slate-200 outline-none placeholder:text-slate-600 focus:border-indigo-500"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={downloadHistoryCsv}
                    disabled={
                      historyFilter === 'meetings'
                        ? historyEvents.length === 0
                        : historyFilter === 'tasks'
                          ? historyTasks.length === 0
                          : historyTasks.length === 0 && historyEvents.length === 0
                    }
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download className="h-4 w-4" />
                    📥 Unduh Laporan (.CSV)
                  </button>
                </div>
              </div>

              {historyFilter !== 'meetings' && (
                <section className="mb-8">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-slate-200">
                      Arsip Tugas Selesai & Dokumen
                    </h3>
                    <span className="text-[11px] text-slate-500">
                      {historyTasks.length} tugas
                    </span>
                  </div>
                  {historyTasks.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center">
                      <CheckSquare className="mx-auto mb-2 h-6 w-6 text-slate-700" />
                      <p className="text-xs text-slate-500">Tidak ada arsip tugas yang cocok.</p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {historyTasks.map((task) => {
                        const taskDate = getTaskHistoryDate(task);
                        const leaderName = getHistoryPersonName(
                          task.created_by,
                          members,
                          leaders,
                          currentUser?.id,
                          profile?.full_name
                        );
                        const executorName = task.assignee_id
                          ? getHistoryPersonName(
                              task.assignee_id,
                              members,
                              leaders,
                              currentUser?.id,
                              profile?.full_name
                            )
                          : 'Seluruh Tim';
                        return (
                          <article
                            key={task.id}
                            className="rounded-xl border border-slate-800 bg-slate-900 p-4 sm:p-5"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="min-w-0">
                                <h4 className="text-sm font-semibold text-slate-100">
                                  {task.title}
                                </h4>
                                <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-400">
                                  {task.description || 'Tidak ada detail perintah tugas.'}
                                </p>
                              </div>
                              <span className="shrink-0 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-medium text-emerald-300">
                                {task.status === 'done' ? 'Selesai' : 'Hasil dikirim'}
                              </span>
                            </div>
                            {task.review_status === 'well_done' && (
                              <p className="mt-3 inline-flex rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
                                🌟 Well Done — Disetujui Leader
                              </p>
                            )}
                            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
                              <span className="inline-flex items-center gap-1.5">
                                <Clock3 className="h-3.5 w-3.5 text-slate-500" />
                                Selesai:{' '}
                                {taskDate
                                  ? new Date(taskDate).toLocaleString('id-ID', {
                                      dateStyle: 'medium',
                                      timeStyle: 'short',
                                    })
                                  : 'Tanggal tidak tersedia'}
                              </span>
                              <span>
                                Leader pemberi tugas: <strong className="font-medium text-slate-300">{leaderName}</strong>
                              </span>
                              <span>
                                Pelaksana: <strong className="font-medium text-slate-300">{executorName}</strong>
                              </span>
                            </div>
                            {(task.instruction_file_url || task.submission_file_url) && (
                              <div className="mt-4 flex flex-wrap gap-2">
                                {task.instruction_file_url && (
                                  <a
                                    href={task.instruction_file_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    download={task.instruction_file_name || true}
                                    className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/25 bg-indigo-500/10 px-3 py-2 text-[11px] font-medium text-indigo-200 transition hover:bg-indigo-500/20"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    📄 Dokumen Tugas (Leader)
                                  </a>
                                )}
                                {task.submission_file_url && (
                                  <a
                                    href={task.submission_file_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    download={task.submission_file_name || true}
                                    className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/20"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    ✅ Dokumen Hasil (Member/Leader)
                                  </a>
                                )}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {historyFilter !== 'tasks' && (
                <section>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-slate-200">Riwayat Rapat</h3>
                    <span className="text-[11px] text-slate-500">
                      {historyEvents.length} agenda
                    </span>
                  </div>
                  {historyEvents.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-800 p-8 text-center">
                      <CalendarDays className="mx-auto mb-2 h-6 w-6 text-slate-700" />
                      <p className="text-xs text-slate-500">Tidak ada riwayat rapat yang cocok.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {historyEvents.map((event) => {
                        const online = isOnlineEvent(event);
                        const eventType = online
                          ? 'Rapat Online'
                          : event.meeting_type === 'offline'
                            ? 'Rapat Offline'
                            : 'Agenda Tim';
                        const organizer = getHistoryPersonName(
                          event.created_by,
                          members,
                          leaders,
                          currentUser?.id,
                          profile?.full_name
                        );
                        return (
                          <article
                            key={event.id}
                            className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4"
                          >
                            <div className="rounded-lg bg-indigo-500/10 p-2 text-indigo-300">
                              {online ? (
                                <Video className="h-4 w-4" />
                              ) : event.meeting_type === 'offline' ? (
                                <MapPin className="h-4 w-4" />
                              ) : (
                                <CalendarDays className="h-4 w-4" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <h4 className="text-sm font-medium text-slate-100">{event.title}</h4>
                              <p className="mt-1 text-xs text-slate-400">
                                {new Date(event.start_time).toLocaleDateString('id-ID', {
                                  dateStyle: 'medium',
                                })}{' '}
                                ·{' '}
                                {new Date(event.start_time).toLocaleTimeString('id-ID', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}{' '}
                                –{' '}
                                {new Date(event.end_time).toLocaleTimeString('id-ID', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </p>
                              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                                <span
                                  className={`rounded-full px-2 py-0.5 ${
                                    online
                                      ? 'bg-indigo-500/10 text-indigo-300'
                                      : event.meeting_type === 'offline'
                                        ? 'bg-amber-500/10 text-amber-200'
                                        : 'bg-slate-800 text-slate-400'
                                  }`}
                                >
                                  {eventType}
                                </span>
                                {event.location && <span>Tempat: {event.location}</span>}
                                <span>Penjadwal: {organizer}</span>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </section>
          )}

          {activeTab === 'profile' && (
            <section className="mx-auto w-full max-w-3xl p-5 sm:p-8">
              <div className="mb-6">
                <h2 className="text-xl font-semibold text-slate-100">Profil & Pengaturan Akun</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Perbarui informasi profil dan nama workspace Anda.
                </p>
                <span className="mt-3 inline-flex rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-medium text-indigo-200">
                  {roleBadge}
                </span>
              </div>
              <form
                onSubmit={saveSettings}
                className="space-y-6 rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-7"
              >
                <div>
                  <p className="mb-3 text-sm font-medium text-slate-200">Foto Profil</p>
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-indigo-400 to-violet-600 text-2xl font-bold text-white">
                      {settingsAvatarUrl ? (
                        <img
                          src={settingsAvatarUrl}
                          alt="Pratinjau foto profil"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        avatarInitial
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => avatarFileInputRef.current?.click()}
                        className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 transition hover:bg-slate-800"
                      >
                        <Upload className="h-4 w-4" />
                        Upload gambar
                      </button>
                      {settingsAvatarUrl && (
                        <button
                          type="button"
                          onClick={() => setSettingsAvatarUrl('')}
                          className="rounded-lg px-3 py-2 text-xs text-slate-400 hover:text-red-300"
                        >
                          Hapus foto
                        </button>
                      )}
                    </div>
                    <input
                      ref={avatarFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarFile}
                      className="hidden"
                      aria-label="Upload foto profil"
                    />
                  </div>
                  <label className="mt-4 block text-xs text-slate-400">
                    Atau gunakan URL foto
                    <input
                      type="url"
                      value={settingsAvatarUrl.startsWith('data:image/') ? '' : settingsAvatarUrl}
                      onChange={(event) => setSettingsAvatarUrl(event.target.value)}
                      placeholder="https://contoh.com/foto.jpg"
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </label>
                  <p className="mt-1.5 text-[11px] text-slate-600">
                    Gambar yang diunggah dibatasi hingga 2 MB.
                  </p>
                </div>
                <label className="block text-xs font-medium text-slate-300">
                  Nama Lengkap
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={settingsFullName}
                    onChange={(event) => setSettingsFullName(event.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                    placeholder="Nama Anda"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-300">
                  Peran
                  <select
                    value={settingsRole}
                    onChange={(event) => {
                      setSettingsRole(event.target.value as 'leader' | 'member');
                      if (event.target.value === 'leader') setSettingsLeaderId('');
                    }}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                  >
                    <option value="leader">Leader</option>
                    <option value="member">Member</option>
                  </select>
                </label>
                {settingsRole === 'member' && (
                  <label className="block text-xs font-medium text-slate-300">
                    Leader Pembimbing
                    <select
                      required
                      value={settingsLeaderId}
                      onChange={(event) => setSettingsLeaderId(event.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                    >
                      <option value="">Pilih Leader...</option>
                      {leaders.map((leader) => (
                        <option key={leader.id} value={leader.id}>
                          {leader.full_name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="block text-xs font-medium text-slate-300">
                  Nama Workspace
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={settingsWorkspaceName}
                    onChange={(event) => setSettingsWorkspaceName(event.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-slate-100 outline-none focus:border-indigo-500"
                    placeholder="Nama workspace"
                  />
                </label>
                <div className="flex justify-end border-t border-slate-800 pt-5">
                  <button
                    type="submit"
                    disabled={
                      busy ||
                      !settingsFullName.trim() ||
                      !settingsWorkspaceName.trim() ||
                      (settingsRole === 'member' && !settingsLeaderId)
                    }
                    className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy ? 'Menyimpan...' : 'Simpan perubahan'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {activeTab === 'inbox' && (
            <section className="mx-auto max-w-4xl p-5 sm:p-8">
              <div className="mb-7 rounded-xl border border-slate-800 bg-slate-900 p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h2 className="text-sm font-semibold text-slate-200">Agenda Mendatang</h2>
                  <span className="text-[11px] text-slate-500">
                    {upcomingAgendaEvents.length} agenda
                  </span>
                </div>
                {upcomingAgendaEvents.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">
                    Belum ada jadwal mendatang.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {upcomingAgendaEvents.map((event) => (
                      <article
                        key={event.id}
                        className="flex items-start gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3"
                      >
                        <div className="mt-0.5 rounded-lg bg-indigo-500/10 p-2 text-indigo-300">
                          {isOnlineEvent(event) ? (
                            <Video className="h-4 w-4" />
                          ) : event.meeting_type === 'offline' ? (
                            <MapPin className="h-4 w-4" />
                          ) : (
                            <CalendarDays className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-slate-200">{event.title}</p>
                          <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                            <Clock3 className="h-3 w-3 shrink-0" />
                            {new Date(event.start_time).toLocaleString('id-ID', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </p>
                          {isOnlineEvent(event) ? (
                            <p className="mt-1 text-[11px] text-indigo-300">Rapat Online</p>
                          ) : event.meeting_type === 'offline' ? (
                            <p className="mt-1 text-[11px] text-slate-300">
                              Rapat Offline · {event.location || 'Lokasi belum ditentukan'}
                            </p>
                          ) : null}
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
              <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">Notifikasi aktivitas tim</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {notifications.filter((notification) => !notification.is_read).length} belum dibaca
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void markAllNotificationsRead()}
                  disabled={!notifications.some((notification) => !notification.is_read)}
                  className="flex items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <CheckCheck className="h-4 w-4" />
                  Tandai semua sudah dibaca
                </button>
              </div>
              <div className="space-y-2">
                {notifications.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-800 p-12 text-center">
                    <Bell className="mx-auto mb-3 h-7 w-7 text-slate-700" />
                    <p className="text-sm text-slate-400">Kotak masuk masih kosong</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Notifikasi aktivitas tim akan muncul di sini.
                    </p>
                  </div>
                ) : (
                  notifications.map((notification) => (
                    <article
                      key={notification.id}
                      className={`flex items-start gap-3 rounded-xl border p-4 ${
                        notification.is_read
                          ? 'border-slate-800 bg-slate-900/60'
                          : 'border-indigo-500/20 bg-slate-900'
                      }`}
                    >
                      <div className="mt-0.5 rounded-lg bg-indigo-500/10 p-2 text-indigo-300">
                        <Bell className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {!notification.is_read && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-400" />
                          )}
                          <p className="text-sm font-medium text-slate-200">{notification.title}</p>
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-400">
                          {notification.content}
                        </p>
                        <time className="mt-2 block text-[10px] text-slate-600">
                          {new Date(notification.created_at).toLocaleString('id-ID')}
                        </time>
                      </div>
                      {!notification.is_read && (
                        <button
                          type="button"
                          onClick={() => void markNotificationRead(notification.id)}
                          aria-label={`Tandai notifikasi ${notification.title} sudah dibaca`}
                          title="Tandai sudah dibaca"
                          className="shrink-0 rounded-lg p-2 text-slate-500 transition hover:bg-emerald-500/10 hover:text-emerald-300"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void deleteNotification(notification.id)}
                        aria-label={`Hapus notifikasi ${notification.title}`}
                        title="Hapus notifikasi"
                        className="shrink-0 rounded-lg p-2 text-slate-500 transition hover:bg-red-500/10 hover:text-red-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </article>
                  ))
                )}
              </div>
            </section>
          )}
        </div>
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-800/80 px-6 py-2 text-xs text-slate-500">
          <span>© 2026 Team-Hub • Creator Aplikasi: Derry Ngamal Kulas</span>
          <span>v1.0</span>
        </footer>
        {activeModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setActiveModal(null);
            }}
          >
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="teamhub-modal-title"
              className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
                <div>
                  <h2 id="teamhub-modal-title" className="text-sm font-semibold text-slate-100">
                    Pusat Bantuan
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Panduan singkat untuk bekerja dengan Team-Hub.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  aria-label="Tutup"
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-5 p-5">
                  <div className="space-y-3">
                    <article className="flex gap-3">
                      <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                      <div>
                        <h3 className="text-xs font-semibold text-slate-200">Obrolan Tim</h3>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          Kirim pesan ke ruang obrolan bersama. Tekan Enter untuk mengirim dan
                          Shift + Enter untuk membuat baris baru.
                        </p>
                      </div>
                    </article>
                    <article className="flex gap-3">
                      <Video className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                      <div>
                        <h3 className="text-xs font-semibold text-slate-200">Rapat Video</h3>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          Mulai rapat instan atau salin link undangan Jitsi untuk dibagikan.
                        </p>
                      </div>
                    </article>
                    <article className="flex gap-3">
                      <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                      <div>
                        <h3 className="text-xs font-semibold text-slate-200">Kalender</h3>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          Jadwalkan rapat dan lihat agenda ruang kerja yang akan datang.
                        </p>
                      </div>
                    </article>
                    <article className="flex gap-3">
                      <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                      <div>
                        <h3 className="text-xs font-semibold text-slate-200">Tugas</h3>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          Buat tugas lalu ubah statusnya dari To Do ke In Progress atau Done.
                        </p>
                      </div>
                    </article>
                    <article className="flex gap-3">
                      <FileText className="mt-0.5 h-4 w-4 shrink-0 text-indigo-300" />
                      <div>
                        <h3 className="text-xs font-semibold text-slate-200">                        Notulensi</h3>
                        <p className="mt-1 text-xs leading-5 text-slate-500">
                          Tulis notulensi rapat atau catatan tim, lalu simpan perubahan ke
                          workspace.
                        </p>
                      </div>
                    </article>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                    <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold text-slate-200">
                      <span className="rounded bg-slate-800 p-1 text-slate-400">
                        <Menu className="h-3.5 w-3.5" />
                      </span>
                      Shortcut keyboard
                    </h3>
                    <dl className="space-y-2.5 text-xs">
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-slate-400">Fokus ke pencarian</dt>
                        <dd className="flex gap-1">
                          <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-300">
                            Ctrl
                          </kbd>
                          <span className="text-slate-600">/</span>
                          <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-300">
                            ⌘
                          </kbd>
                          <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-300">
                            K
                          </kbd>
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-slate-400">Kirim pesan</dt>
                        <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-300">
                          Enter
                        </kbd>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-slate-400">Baris baru dalam pesan</dt>
                        <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-300">
                          Shift + Enter
                        </kbd>
                      </div>
                      <div className="flex items-center justify-between gap-4">
                        <dt className="text-slate-400">Tutup dialog/menu</dt>
                        <kbd className="rounded border border-slate-700 bg-slate-900 px-1.5 py-1 text-[10px] text-slate-300">
                          Esc
                        </kbd>
                      </div>
                    </dl>
                  </div>
                  <div className="flex justify-end border-t border-slate-800 pt-4">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="rounded-lg bg-slate-800 px-4 py-2 text-xs text-slate-200 hover:bg-slate-700"
                    >
                      Mengerti
                    </button>
                  </div>
                </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
