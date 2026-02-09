import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { Batch, User, View, Sample, AppContextType, Strain, Tank, BatchModel, ChatMessage, PendingInstruction, UserRole, PersistenceMode } from './types';
import { INITIAL_BATCHES, ADMIN_CODE, INITIAL_STRAINS, INITIAL_TANKS, INITIAL_MODELS, FIREBASE_CONFIG } from './constants';
import LoginView from './views/LoginView';
import Dashboard from './views/Dashboard';
import MonitoringView from './views/MonitoringView';
import NewBatchView from './views/NewBatchView';
import HistoryView from './views/HistoryView';
import Sidebar from './components/Sidebar';
import { useAudio } from './hooks/useAudio';
import SettingsView from './views/SettingsView';
import HistoryDetailView from './views/HistoryDetailView';
import DatabaseView from './views/DatabaseView';
import { exportBatchToExcel } from './services/excelExportService'; // NEW IMPORT

// Firebase Imports
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, doc, setDoc, getDocs, onSnapshot, query, writeBatch, serverTimestamp, orderBy, deleteDoc } from 'firebase/firestore';

export const AppContext = React.createContext<AppContextType | null>(null);

// Initialize Firebase (only once)
const firebaseApp = initializeApp(FIREBASE_CONFIG);
const db = getFirestore(firebaseApp);

// Helper to get collection reference
const getCollectionRef = (collectionName: string) => collection(db, collectionName);

// Helper to sanitize data for Firestore (remove undefined and functions)
const sanitizeData = (data: any) => {
    return JSON.parse(JSON.stringify(data));
};

// Helper function to replace commas with dots for number inputs
export const normalizeDecimalInput = (value: string): string => {
    return value.replace(/,/g, '.');
};

const App: React.FC = () => {
    // --- State Management for App Context ---
    const [user, setUser] = useState<User | null>(() => {
        try {
            const saved = localStorage.getItem('fermentrack_session');
            return saved ? JSON.parse(saved) : null;
        } catch { return null; }
    });
    const [view, setViewInternal] = useState<View>('dashboard'); // Renamed internal setter
    
    // Persistence Mode (local or firebase)
    const [persistenceMode, setPersistenceMode] = useState<PersistenceMode>(() => {
        try {
            const savedMode = localStorage.getItem('fermentrack_persistence_mode');
            return savedMode === 'firebase' ? 'firebase' : 'local';
        } catch {
            return 'local';
        }
    });
    const [isFirebaseConnected, setIsFirebaseConnected] = useState<boolean>(false);
    const [hasLocalDataForMigration, setHasLocalDataForMigration] = useState<boolean>(false);

    // Data states, initialized to empty arrays
    const [batches, setBatches] = useState<Batch[]>([]);
    const [batchModels, setBatchModels] = useState<BatchModel[]>([]);
    const [strains, setStrains] = useState<Strain[]>([]);
    const [tanks, setTanks] = useState<Tank[]>([]);
    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
    const [pendingInstructions, setPendingInstructions] = useState<PendingInstruction[]>([]);

    const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
    const [selectedHistoryBatchId, setSelectedHistoryBatchId] = useState<string | null>(null);
    const [isSidebarExpanded, setIsSidebarExpanded] = useState<boolean>(true);
    const [isAlarmSystemEnabled, setIsAlarmSystemEnabled] = useState<boolean>(true);

    const { play, stop, toggleMute, isMuted, resume, unmute, playNotification } = useAudio();

    const toggleAlarmSystem = useCallback(() => {
        setIsAlarmSystemEnabled(prev => !prev);
    }, []);

    const getCurrentShift = useCallback((): 'DIURNO' | 'NOTURNO' => {
        const hour = new Date().getHours();
        return (hour >= 6 && hour < 18) ? 'DIURNO' : 'NOTURNO';
    }, []);

    // --- Persistence Hooks and Callbacks ---

    // Save/Load to Local Storage
    const saveDataToLocalStorage = useCallback((key: string, data: any) => {
        localStorage.setItem(`fermentrack_${key}`, JSON.stringify(data));
    }, []);

    const loadDataFromLocalStorage = useCallback((key: string, initialData: any) => {
        try {
            const saved = localStorage.getItem(`fermentrack_${key}`);
            return saved ? JSON.parse(saved) : initialData;
        } catch {
            console.error(`Error loading ${key} from localStorage, using initial data.`);
            return initialData;
        }
    }, []);

    // Firebase Sync Functions
    const saveCollectionToFirebase = useCallback(async (collectionName: string, id: string, data: any) => {
        if (persistenceMode !== 'firebase') return;
        try {
            await setDoc(doc(db, collectionName, id), sanitizeData(data));
        } catch (error) {
            console.error(`Error saving ${collectionName}/${id} to Firebase:`, error);
            setIsFirebaseConnected(false); // Assume disconnection on write error
        }
    }, [persistenceMode]);

    const deleteCollectionFromFirebase = useCallback(async (collectionName: string, id: string) => {
        if (persistenceMode !== 'firebase') return;
        try {
            await deleteDoc(doc(db, collectionName, id));
            console.log(`Document ${collectionName}/${id} deleted from Firebase.`);
        } catch (error) {
            console.error(`Error deleting ${collectionName}/${id} from Firebase:`, error);
            setIsFirebaseConnected(false);
        }
    }, [persistenceMode]);

    const fetchDataFromFirebase = useCallback(async (collectionName: string) => {
        if (persistenceMode !== 'firebase') return [];
        try {
            const querySnapshot = await getDocs(getCollectionRef(collectionName));
            const data = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            setIsFirebaseConnected(true);
            return data;
        } catch (error) {
            console.error(`Error fetching ${collectionName} from Firebase:`, error);
            setIsFirebaseConnected(false);
            return [];
        }
    }, [persistenceMode]);

    // Firestore Real-time Listeners
    useEffect(() => {
        if (persistenceMode === 'firebase') {
            const unsubscribes: (() => void)[] = [];

            const setupListener = (collectionName: string, setState: React.Dispatch<React.SetStateAction<any[]>>, orderField?: string) => {
                const q = orderField ? query(getCollectionRef(collectionName), orderBy(orderField)) : getCollectionRef(collectionName);
                const unsubscribe = onSnapshot(q, (snapshot) => {
                    const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                    setState(data as any); // Cast to any as type inference is complex here
                    setIsFirebaseConnected(true);
                }, (error) => {
                    console.error(`Error listening to ${collectionName}:`, error);
                    setIsFirebaseConnected(false);
                });
                unsubscribes.push(unsubscribe);
            };

            setupListener('batches', setBatches, 'id');
            setupListener('batchModels', setBatchModels, 'name');
            setupListener('strains', setStrains, 'name');
            setupListener('tanks', setTanks, 'name');
            setupListener('chatMessages', setChatMessages, 'timestamp');
            setupListener('pendingInstructions', setPendingInstructions, 'timestamp');

            return () => unsubscribes.forEach(unsub => unsub());
        } else {
            // Load from localStorage if not in firebase mode
            setBatches(loadDataFromLocalStorage('batches', INITIAL_BATCHES));
            setBatchModels(loadDataFromLocalStorage('models', INITIAL_MODELS));
            setStrains(loadDataFromLocalStorage('strains', INITIAL_STRAINS));
            setTanks(loadDataFromLocalStorage('tanks', INITIAL_TANKS));
            setChatMessages(loadDataFromLocalStorage('chat', []));
            setPendingInstructions(loadDataFromLocalStorage('pending_instructions', []));
            setIsFirebaseConnected(false); // Not connected to Firebase in local mode
            
            // Check if local data exists for potential migration
            const localBatches = localStorage.getItem('fermentrack_batches');
            const firebaseBatchesExist = batches.length > 0; // Assuming batches is a good indicator
            if (localBatches && JSON.parse(localBatches).length > 0 && !firebaseBatchesExist) {
                setHasLocalDataForMigration(true);
            } else {
                setHasLocalDataForMigration(false);
            }
        }
    }, [persistenceMode, loadDataFromLocalStorage]); // Re-run effect when persistenceMode changes


    // Effect to persist persistenceMode setting
    useEffect(() => {
        localStorage.setItem('fermentrack_persistence_mode', persistenceMode);
    }, [persistenceMode]);

    // Effect to persist chatMessages to localStorage when in local mode
    useEffect(() => {
        if (persistenceMode === 'local') {
            saveDataToLocalStorage('chat', chatMessages);
        }
    }, [chatMessages, persistenceMode, saveDataToLocalStorage]);

    // Effect to persist pendingInstructions to localStorage when in local mode
    useEffect(() => {
        if (persistenceMode === 'local') {
            saveDataToLocalStorage('pending_instructions', pendingInstructions);
        }
    }, [pendingInstructions, persistenceMode, saveDataToLocalStorage]);


    const migrateLocalDataToFirebase = useCallback(async () => {
        if (persistenceMode !== 'firebase') return;

        const confirmMigration = window.confirm(
            "Você está prestes a migrar todos os dados locais para o Firebase. Isso pode sobrescrever dados existentes no Firebase. Deseja continuar?"
        );

        if (!confirmMigration) return;

        try {
            const localBatches = loadDataFromLocalStorage('batches', []);
            const localModels = loadDataFromLocalStorage('models', []);
            const localStrains = loadDataFromLocalStorage('strains', []);
            const localTanks = loadDataFromLocalStorage('tanks', []);
            const localChatMessages = loadDataFromLocalStorage('chat', []);
            const localPendingInstructions = loadDataFromLocalStorage('pending_instructions', []);

            const batch = writeBatch(db);

            localBatches.forEach((data: Batch) => {
                const docRef = doc(db, 'batches', data.id);
                batch.set(docRef, sanitizeData(data));
            });
            localModels.forEach((data: BatchModel) => {
                const docRef = doc(db, 'batchModels', data.id);
                batch.set(docRef, sanitizeData(data));
            });
            localStrains.forEach((data: Strain) => {
                const docRef = doc(db, 'strains', data.id);
                batch.set(docRef, sanitizeData(data));
            });
            localTanks.forEach((data: Tank) => {
                const docRef = doc(db, 'tanks', data.id);
                batch.set(docRef, sanitizeData(data));
            });
            localChatMessages.forEach((data: ChatMessage) => {
                const docRef = doc(db, 'chatMessages', data.id);
                // Ensure timestamp is a serverTimestamp if it's meant to be that way in Firestore
                batch.set(docRef, { ...sanitizeData(data), timestamp: data.timestamp });
            });
            localPendingInstructions.forEach((data: PendingInstruction) => {
                const docRef = doc(db, 'pendingInstructions', data.id);
                batch.set(docRef, sanitizeData(data));
            });

            await batch.commit();
            setHasLocalDataForMigration(false);
            alert("Migração concluída com sucesso!");
        } catch (error) {
            console.error("Erro ao migrar dados para o Firebase:", error);
            alert("Falha na migração dos dados. Verifique o console para detalhes.");
        }
    }, [persistenceMode, loadDataFromLocalStorage]);


    // --- CRUD Operations (using persistenceMode) ---

    // Public API for setting the view, now controlling sidebar
    const setView = useCallback((newView: View) => {
        setViewInternal(newView); // Update the actual view state
        if (newView === 'monitoring') {
            setIsSidebarExpanded(false); // Close sidebar only for monitoring view
        } else {
            setIsSidebarExpanded(true); // Open for dashboard and other navigation views
        }
    }, [setViewInternal, setIsSidebarExpanded]); // Dependencies should be stable

    // Chat Messages is handled by its dedicated useEffect
    const addChatMessage = useCallback(async (text: string, batchId?: string) => {
        if (!user) return;
        
        let processedText = text;

        if (user.role === 'admin' && (text.includes(';') || text.includes(','))) {
            const parts = text.split(/[;,]/).map(p => p.trim()).filter(p => p.length > 0);
            if (parts.length > 1) {
                processedText = parts.map(p => `• ${p}`).join('\n');
            }
        }

        const newMessage: ChatMessage = {
            id: `msg-${Date.now()}`,
            senderName: user.name,
            senderRole: user.role,
            text: processedText,
            timestamp: new Date().toISOString(),
            batchId,
            isInstruction: false, // Default to false
            isRead: false
        };

        if (user.role === 'admin' && batchId) {
            const lowerText = text.toLowerCase();
            let parameter: PendingInstruction['parameter'] | null = null;
            let direction: PendingInstruction['direction'] | null = null;

            if (lowerText.includes('temperatura') || lowerText.includes('temp')) parameter = 'temp';
            else if (lowerText.includes('ph')) parameter = 'ph';
            else if (lowerText.includes('od') || lowerText.includes('oxigênio')) parameter = 'od';
            else if (lowerText.includes('pressão') || lowerText.includes('pres')) parameter = 'pressure';
            else if (lowerText.includes('agitação')) parameter = 'agitation';

            if (lowerText.includes('baixar') || lowerText.includes('diminuir') || lowerText.includes('reduzir')) direction = 'lower';
            else if (lowerText.includes('aumentar') || lowerText.includes('subir') || lowerText.includes('elevar')) direction = 'higher';

            if (parameter && direction) {
                const batch = batches.find(b => b.id === batchId);
                const lastVal = batch?.samples[batch.samples.length - 1]?.[parameter] || 0;
                
                const newInst: PendingInstruction = {
                    id: newMessage.id,
                    text: processedText,
                    timestamp: newMessage.timestamp,
                    batchId,
                    parameter,
                    direction,
                    baseValue: lastVal
                };
                if (persistenceMode === 'firebase') {
                    await saveCollectionToFirebase('pendingInstructions', newInst.id, newInst);
                } else {
                    setPendingInstructions(prev => [...prev, newInst]);
                }
                newMessage.isInstruction = true;
            }
        }
        
        const messagesToUpdate = [];
        messagesToUpdate.push(newMessage);

        if (user.role === 'operator') {
            const lowerText = text.toLowerCase();
            const actionKeywords = ['limpeza', 'sensor', 'troquei', 'iniciei', 'finalizei', 'ajuste'];
            if (actionKeywords.some(key => lowerText.includes(key))) {
                messagesToUpdate.push({
                    id: `assist-${Date.now()}`,
                    senderName: 'ASSISTENTE',
                    senderRole: 'admin',
                    text: 'Recebido. Evento registrado no histórico do chat.',
                    timestamp: new Date().toISOString(),
                    batchId,
                    isRead: true
                });
            }
        }

        if (persistenceMode === 'firebase') {
            await Promise.all(messagesToUpdate.map(msg => saveCollectionToFirebase('chatMessages', msg.id, msg)));
        } else {
            setChatMessages(prev => [...prev, ...messagesToUpdate]);
        }

        playNotification(user.role);
    }, [user, batches, playNotification, persistenceMode, saveCollectionToFirebase]);

    const markMessagesAsRead = useCallback(async (batchId?: string) => {
        if (persistenceMode === 'firebase') {
            const batch = writeBatch(db);
            chatMessages.filter(msg => (msg.batchId === batchId || !msg.batchId) && !msg.isRead).forEach(msg => {
                const docRef = doc(db, 'chatMessages', msg.id);
                batch.update(docRef, { isRead: true });
            });
            await batch.commit();
        } else {
            setChatMessages(prev => prev.map(msg => 
                (msg.batchId === batchId || !msg.batchId) ? { ...msg, isRead: true } : msg
            ));
        }
    }, [chatMessages, persistenceMode]);

    const checkInstructionCompliance = useCallback(async (batchId: string, newSample: Omit<Sample, 'timestamp'>) => {
        if (persistenceMode === 'firebase') {
            const batch = writeBatch(db);
            pendingInstructions.filter(inst => {
                if (inst.batchId !== batchId) return true;
                
                const newVal = newSample[inst.parameter] as number;
                const complied = inst.direction === 'lower' 
                    ? newVal < inst.baseValue 
                    : newVal > inst.baseValue;

                if (complied) {
                    const docRef = doc(db, 'pendingInstructions', inst.id);
                    batch.delete(docRef); // Or update with a 'completed' flag
                    return false;
                }
                return true;
            });
            await batch.commit();
        } else {
            setPendingInstructions(prev => {
                const filtered = prev.filter(inst => {
                    if (inst.batchId !== batchId) return true;
                    
                    const newVal = newSample[inst.parameter] as number;
                    const complied = inst.direction === 'lower' 
                        ? newVal < inst.baseValue 
                        : newVal > inst.baseValue;

                    if (complied) return false;
                    return true;
                });
                return filtered;
            });
        }
    }, [pendingInstructions, persistenceMode]);

    const addSampleToBatch = useCallback(async (batchId: string, sample: Omit<Sample, 'timestamp'>) => {
        const newSampleObj = { ...sample, timestamp: new Date().toISOString() };

        if (persistenceMode === 'firebase') {
            const batchToUpdate = batches.find(b => b.id === batchId);
            if (batchToUpdate) {
                const updatedSamples = [...batchToUpdate.samples, newSampleObj];
                await saveCollectionToFirebase('batches', batchId, { ...batchToUpdate, samples: updatedSamples });
            }
        } else {
            setBatches(prev => {
                const newBatches = prev.map(b => {
                    if (b.id === batchId) {
                        const updatedSamples = [...b.samples, newSampleObj];
                        return { ...b, samples: updatedSamples };
                    }
                    return b;
                });
                saveDataToLocalStorage('batches', newBatches); // Save updated batches to local storage
                return newBatches;
            });
        }
        
        // Validação de desvio para disparo de alarme
        const b = batches.find(b_ => b_.id === batchId);
        if (b) {
            const t = b.targets;
            const isOut = sample.temp < t.temp.min || sample.temp > t.temp.max ||
                          sample.ph < t.ph.min || sample.ph > t.ph.max ||
                          sample.od < t.od.min || sample.od > t.od.max ||
                          sample.pressure < t.pressure.min || sample.pressure > t.pressure.max;
            
            if (isOut && isAlarmSystemEnabled && !isMuted) {
                playNotification('admin'); // Dispara alarme de supervisor para desvio técnico
            }
        }
        
        await checkInstructionCompliance(batchId, sample);
        unmute();
    }, [unmute, checkInstructionCompliance, isAlarmSystemEnabled, isMuted, playNotification, persistenceMode, batches, saveDataToLocalStorage, saveCollectionToFirebase]);

    const login = useCallback((name: string, code?: string) => {
        const role: UserRole = code === ADMIN_CODE ? 'admin' : 'operator';
        resume();
        const session = { name: name.trim() || 'Colaborador', role, loginShift: getCurrentShift(), loginTime: new Date().toISOString() };
        localStorage.setItem('fermentrack_session', JSON.stringify(session));
        setUser(session);
        setViewInternal('dashboard'); // Ensure dashboard is set after login
        setIsSidebarExpanded(true); // Ensure sidebar is open after login
    }, [resume, getCurrentShift, setViewInternal, setIsSidebarExpanded]); // Added setViewInternal and setIsSidebarExpanded to dependencies

    const logout = useCallback(() => { 
        stop(); 
        localStorage.removeItem('fermentrack_session');
        setUser(null); 
        setViewInternal('dashboard'); // Use internal setter here
        setSelectedBatchId(null); 
        setIsSidebarExpanded(true); // Ensure sidebar is open on logout
    }, [stop, setViewInternal, setIsSidebarExpanded]); // Added setViewInternal and setIsSidebarExpanded to dependencies

    const selectBatch = useCallback((batchId: string) => { 
        setSelectedBatchId(batchId); 
        setView('monitoring'); // This call to setView will now handle setIsSidebarExpanded(false)
    }, [setView]);

    const selectHistoryBatch = useCallback((batchId: string) => { setSelectedHistoryBatchId(batchId); setView('history-detail'); }, [setView]);

    const updateSampleInBatch = useCallback(async (batchId: string, timestamp: string, updatedSample: Partial<Sample>) => {
        if (persistenceMode === 'firebase') {
            const batchToUpdate = batches.find(b => b.id === batchId);
            if (batchToUpdate) {
                const updatedSamples = batchToUpdate.samples.map(s => s.timestamp === timestamp ? { ...s, ...updatedSample, isEdited: true } : s);
                await saveCollectionToFirebase('batches', batchId, { ...batchToUpdate, samples: updatedSamples });
            }
        } else {
            setBatches(prev => {
                const newBatches = prev.map(b => b.id === batchId ? { ...b, samples: b.samples.map(s => s.timestamp === timestamp ? { ...s, ...updatedSample, isEdited: true } : s) } : b);
                saveDataToLocalStorage('batches', newBatches); // Save updated batches to local storage
                return newBatches;
            });
        }
    }, [persistenceMode, batches, saveCollectionToFirebase, saveDataToLocalStorage]);
    
    const addBatch = useCallback(async (newBatch: Omit<Batch, 'samples' | 'status'>) => {
        const batchToAdd = { ...newBatch, samples: [], status: 'active' as const };
        if (persistenceMode === 'firebase') {
            await saveCollectionToFirebase('batches', batchToAdd.id, batchToAdd);
        } else {
            setBatches(prev => {
                const newBatches = [...prev, batchToAdd];
                saveDataToLocalStorage('batches', newBatches);
                return newBatches;
            });
        }
        setView('dashboard');
    }, [persistenceMode, saveCollectionToFirebase, saveDataToLocalStorage, setView]);

    const updateBatch = useCallback(async (batchId: string, updatedData: Partial<Batch>) => {
        if (persistenceMode === 'firebase') {
            const batchToUpdate = batches.find(b => b.id === batchId);
            if (batchToUpdate) {
                await saveCollectionToFirebase('batches', batchId, { ...batchToUpdate, ...updatedData });
            }
        } else {
            setBatches(prev => {
                const newBatches = prev.map(b => b.id === batchId ? { ...b, ...updatedData } : b);
                saveDataToLocalStorage('batches', newBatches);
                return newBatches;
            });
        }
    }, [persistenceMode, saveCollectionToFirebase, saveDataToLocalStorage]);

    const endBatch = useCallback(async (batchId: string) => {
        const batchToComplete = batches.find(b => b.id === batchId);
        if (!batchToComplete) return;

        if (persistenceMode === 'firebase') {
            await saveCollectionToFirebase('batches', batchId, { ...batchToComplete, status: 'completed' as const });
        } else {
            setBatches(prev => {
                const newBatches = prev.map(b => b.id === batchId ? {...b, status: 'completed' as const} : b);
                saveDataToLocalStorage('batches', newBatches);
                return newBatches;
            });
        }
        
        // --- REMOVIDO: Disparo da exportação automática para Excel ---
        // await exportBatchToExcel(batchToComplete, chatMessages); // This line was removed

        setView('dashboard');
    }, [persistenceMode, saveCollectionToFirebase, saveDataToLocalStorage, setView, batches, chatMessages]);

    const reopenBatch = useCallback(async (batchId: string) => {
        if (persistenceMode === 'firebase') {
            const batchToUpdate = batches.find(b => b.id === batchId);
            if (batchToUpdate) {
                await saveCollectionToFirebase('batches', batchId, { ...batchToUpdate, status: 'active' as const });
            }
        } else {
            setBatches(prev => {
                const newBatches = prev.map(b => b.id === batchId ? { ...b, status: 'active' as const } : b);
                saveDataToLocalStorage('batches', newBatches);
                return newBatches;
            });
        }
        selectBatch(batchId);
    }, [persistenceMode, saveCollectionToFirebase, saveDataToLocalStorage, selectBatch]);

    const addStrain = useCallback(async (strain: Omit<Strain, 'id'>) => {
        const strainToAdd = { ...strain, id: `strain-${Date.now()}` };
        if (persistenceMode === 'firebase') {
            await saveCollectionToFirebase('strains', strainToAdd.id, strainToAdd);
        } else {
            setStrains(prev => {
                const newStrains = [...prev, strainToAdd];
                saveDataToLocalStorage('strains', newStrains);
                return newStrains;
            });
        }
    }, [persistenceMode, saveCollectionToFirebase, saveDataToLocalStorage]);

    const updateStrain = useCallback(async (updatedStrain: Strain) => {
        if (persistenceMode === 'firebase') {
            await saveCollectionToFirebase('strains', updatedStrain.id, updatedStrain);
        } else {
            setStrains(prev => {
                const newStrains = prev.map(s => s.id === updatedStrain.id ? updatedStrain : s);
                saveDataToLocalStorage('strains', newStrains);
                return newStrains;
            });
        }
    }, [persistenceMode, saveCollectionToFirebase, saveDataToLocalStorage]);

    const addTank = useCallback(async (tankName: string) => {
        if (!tankName.trim() || tanks.some(t => t.name.toLowerCase() === tankName.trim().toLowerCase())) return;
        const tankToAdd = { id: `tank-${Date.now()}`, name: tankName.trim() };
        if (persistenceMode === 'firebase') {
            await saveCollectionToFirebase('tanks', tankToAdd.id, tankToAdd);
        } else {
            setTanks(prev => {
                const newTanks = [...prev, tankToAdd].sort((a, b) => a.name.localeCompare(b.name));
                saveDataToLocalStorage('tanks', newTanks);
                return newTanks;
            });
        }
    }, [tanks, persistenceMode, saveCollectionToFirebase, saveDataToLocalStorage]); // Keep 'tanks' in deps for the .some check

    const deleteTank = useCallback(async (tankId: string) => { 
        if (persistenceMode === 'firebase') {
            await deleteCollectionFromFirebase('tanks', tankId);
        } else {
            setTanks(prev => {
                const newTanks = prev.filter(t => t.id !== tankId);
                saveDataToLocalStorage('tanks', newTanks);
                return newTanks;
            });
        }
    }, [persistenceMode, deleteCollectionFromFirebase, saveDataToLocalStorage]);

    const saveAsModel = useCallback(async (batch: Batch, modelName: string) => {
        const newModel: BatchModel = {
            id: `model-${Date.now()}`,
            name: modelName,
            strain: batch.strain,
            volume: batch.volume,
            targets: { ...batch.targets },
            tank: batch.tank
        };
        if (persistenceMode === 'firebase') {
            await saveCollectionToFirebase('batchModels', newModel.id, newModel);
        } else {
            setBatchModels(prev => {
                const newModels = [...prev, newModel];
                saveDataToLocalStorage('models', newModels);
                return newModels;
            });
        }
    }, [persistenceMode, saveCollectionToFirebase, saveDataToLocalStorage]);

    const deleteModel = useCallback(async (modelId: string) => {
        if (persistenceMode === 'firebase') {
            await deleteCollectionFromFirebase('batchModels', modelId);
        } else {
            setBatchModels(prev => {
                const newModels = prev.filter(m => m.id !== modelId);
                saveDataToLocalStorage('models', newModels);
                return newModels;
            });
        }
    }, [persistenceMode, deleteCollectionFromFirebase, saveDataToLocalStorage]);

    const selectedBatch = useMemo(() => batches.find(b => b.id === selectedBatchId) || null, [batches, selectedBatchId]);
    const selectedHistoryBatch = useMemo(() => batches.find(b => b.id === selectedHistoryBatchId) || null, [batches, selectedHistoryBatchId]);

    const unreadMessagesCount = useMemo(() => {
        if (!user || !selectedBatchId) return 0;
        // Count messages that are not from the current user and are unread, specific to the current batch or global.
        return chatMessages.filter(msg => 
            (msg.batchId === selectedBatchId || !msg.batchId) && // Filter for current batch or global messages
            msg.senderName !== user.name && // Exclude messages sent by the current user
            !msg.isRead // Only count unread messages
        ).length;
    }, [chatMessages, selectedBatchId, user?.name]);

    const contextValue = useMemo(() => ({
        user, logout, view, setView, batches, batchModels, selectedBatch, selectBatch, selectedHistoryBatch,
        selectHistoryBatch, reopenBatch, addSampleToBatch, updateSampleInBatch, addBatch, updateBatch, endBatch, isMuted,
        toggleMute, play, stop, strains, addStrain, updateStrain, tanks, addTank, deleteTank, isSidebarExpanded,
        isAlarmSystemEnabled, toggleAlarmSystem, saveAsModel, deleteModel, chatMessages, addChatMessage, markMessagesAsRead, pendingInstructions, playNotification,
        unreadMessagesCount, // Adicionado ao contexto
        // Firebase related
        persistenceMode, setPersistenceMode, isFirebaseConnected, hasLocalDataForMigration, migrateLocalDataToFirebase
    }), [
        user, logout, view, setView, batches, batchModels, selectedBatch, selectBatch, selectedHistoryBatch,
        selectHistoryBatch, reopenBatch, addSampleToBatch, updateSampleInBatch, addBatch, updateBatch, endBatch, isMuted,
        toggleMute, play, stop, strains, addStrain, updateStrain, tanks, addTank, deleteTank,
        isSidebarExpanded, isAlarmSystemEnabled, toggleAlarmSystem, saveAsModel, deleteModel, chatMessages, addChatMessage, markMessagesAsRead, pendingInstructions, playNotification,
        unreadMessagesCount, // Adicionado ao array de dependências
        persistenceMode, setPersistenceMode, isFirebaseConnected, hasLocalDataForMigration, migrateLocalDataToFirebase
    ]);

    if (!user) return <LoginView onLogin={login} />;

    const renderView = () => {
        switch (view) {
            case 'dashboard': return <Dashboard />;
            case 'monitoring': return selectedBatch ? <MonitoringView /> : <Dashboard />;
            case 'new-batch': return <NewBatchView />;
            case 'history': return <HistoryView />;
            case 'history-detail': return <HistoryDetailView />;
            case 'settings': return <SettingsView />;
            case 'database': return <DatabaseView />;
            default: return <Dashboard />;
        }
    };

    return (
        <AppContext.Provider value={contextValue}>
            <div className="flex h-screen bg-gray-100 text-gray-800 font-sans">
                <Sidebar isExpanded={isSidebarExpanded} setExpanded={setIsSidebarExpanded} />
                <main className={`flex-1 transition-all duration-300 ${isSidebarExpanded ? 'ml-64' : 'ml-20'}`}>
                    <div className="h-full overflow-y-auto p-4 md:p-6">
                        <div key={view} className="page-fade-in">{renderView()}</div>
                    </div>
                </main>
            </div>
        </AppContext.Provider>
    );
};

export default App;