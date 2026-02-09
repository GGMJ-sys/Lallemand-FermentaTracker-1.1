export type UserRole = 'admin' | 'operator';
export type PersistenceMode = 'local' | 'firebase';

export interface User {
    name: string;
    role: UserRole;
    loginShift: 'DIURNO' | 'NOTURNO';
    loginTime: string;
}

export interface Target {
    min: number;
    max: number;
}

export interface BatchTargets {
    temp: Target;
    ph: Target;
    od: Target;
    vvm: Target;
    pressure: Target;
    aeration: Target;
    agitation: Target;
}

export interface Sample {
    timestamp: string;
    temp: number;
    ph: number;
    od: number;
    vvm: number;
    pressure: number;
    brix?: number;
    agitation: number;
    aeration: number;
    operatorName: string;
    observation?: string;
    isEdited?: boolean;
}

export type BatchStatus = 'active' | 'completed' | 'hold';

export interface Batch {
    id: string;
    tank: string;
    strain: string;
    volume: number;
    targets: BatchTargets;
    samples: Sample[];
    status: BatchStatus;
}

export interface ChatMessage {
    id: string;
    senderName: string;
    senderRole: UserRole;
    text: string;
    timestamp: string;
    isInstruction?: boolean;
    batchId?: string;
    isRead: boolean;
}

export interface PendingInstruction {
    id: string;
    text: string;
    timestamp: string;
    batchId: string;
    parameter: 'temp' | 'ph' | 'od' | 'pressure' | 'agitation';
    direction: 'lower' | 'higher';
    baseValue: number;
}

export interface BatchModel {
    id: string;
    name: string;
    strain: string;
    volume: number;
    targets: BatchTargets;
    tank?: string;
}

export type View = 'dashboard' | 'monitoring' | 'new-batch' | 'history' | 'settings' | 'history-detail' | 'database';

export interface Strain {
    id: string;
    name: string;
    idealTargets: BatchTargets;
}

export interface Tank {
    id: string;
    name: string;
}

export interface AppContextType {
    user: User | null;
    logout: () => void;
    view: View;
    setView: (view: View) => void;
    batches: Batch[];
    batchModels: BatchModel[];
    selectedBatch: Batch | null;
    selectBatch: (batchId: string) => void;
    selectedHistoryBatch: Batch | null;
    selectHistoryBatch: (batchId: string) => void;
    reopenBatch: (batchId: string) => void;
    addSampleToBatch: (batchId: string, sample: Omit<Sample, 'timestamp'>) => void;
    updateSampleInBatch: (batchId: string, timestamp: string, updatedSample: Partial<Sample>) => void;
    addBatch: (newBatch: Omit<Batch, 'samples' | 'status'>) => void;
    updateBatch: (batchId: string, updatedData: Partial<Batch>) => void;
    endBatch: (batchId: string) => void;
    isMuted: boolean;
    toggleMute: () => void;
    play: () => void;
    stop: () => void;
    strains: Strain[];
    addStrain: (strain: Omit<Strain, 'id'>) => void;
    updateStrain: (strain: Strain) => void;
    tanks: Tank[];
    addTank: (tankName: string) => void;
    deleteTank: (tankId: string) => void;
    isSidebarExpanded: boolean;
    isAlarmSystemEnabled: boolean;
    toggleAlarmSystem: () => void;
    saveAsModel: (batch: Batch, modelName: string) => void;
    deleteModel: (modelId: string) => void;
    chatMessages: ChatMessage[];
    addChatMessage: (text: string, batchId?: string) => void;
    markMessagesAsRead: (batchId?: string) => void;
    pendingInstructions: PendingInstruction[];
    playNotification: (role: UserRole) => void;
    unreadMessagesCount: number; // New: unread messages count for selected batch
    // Firebase related
    persistenceMode: PersistenceMode;
    setPersistenceMode: (mode: PersistenceMode) => void;
    isFirebaseConnected: boolean;
    hasLocalDataForMigration: boolean;
    migrateLocalDataToFirebase: () => Promise<void>;
}