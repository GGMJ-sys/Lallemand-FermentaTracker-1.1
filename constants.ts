
import { Batch, Strain, Tank, BatchModel } from './types';

export const ADMIN_CODE = 'ADMINISTRADOR@LALLEMAND';

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDZ-1wuEZ1MVe6VGrDiyy-zyTLDweBHf-c",
  authDomain: "fermentatrack-lallemand.firebaseapp.com",
  projectId: "fermentatrack-lallemand",
  storageBucket: "fermentatrack-lallemand.firebaseapp.com",
  messagingSenderId: "719261569403",
  appId: "1:719261569403:web:34209cfd6cb27563a9edde"
};

export const INITIAL_STRAINS: Strain[] = [
    {
        id: 'azospirillum',
        name: 'AZOSPIRILLUM',
        idealTargets: {
            temp: { min: 10, max: 20 },
            ph: { min: 4.2, max: 4.8 },
            od: { min: 8, max: 12 },
            vvm: { min: 0.1, max: 0.5 },
            pressure: { min: 0.8, max: 1.5 },
            aeration: { min: 5, max: 15 },
            agitation: { min: 50, max: 150 },
        }
    },
    {
        id: 'clonostachys',
        name: 'CLONOSTACHYS',
        idealTargets: {
            temp: { min: 15, max: 30 },
            ph: { min: 3.0, max: 4.0 },
            od: { min: 2, max: 10 },
            vvm: { min: 0.0, max: 0.2 },
            pressure: { min: 0.0, max: 0.5 },
            aeration: { min: 0, max: 5 },
            agitation: { min: 20, max: 80 },
        }
    },
    {
        id: 's-cerevisae',
        name: 'S. CEREVISAE',
        idealTargets: {
            temp: { min: 28, max: 34 },
            ph: { min: 4.5, max: 5.5 },
            od: { min: 20, max: 80 },
            vvm: { min: 0.5, max: 1.5 },
            pressure: { min: 0.4, max: 0.8 },
            aeration: { min: 20, max: 50 },
            agitation: { min: 200, max: 500 },
        }
    }
];

export const INITIAL_TANKS: Tank[] = [
    { id: 'tk-alpha', name: 'TANQUE-ALPHA (10kL)' },
    { id: 'tk-beta', name: 'TANQUE-BETA (10kL)' },
    { id: 'tk-gamma', name: 'TANQUE-GAMMA (25kL)' },
    { id: 'tk-delta', name: 'TANQUE-DELTA (25kL)' },
    { id: 'tk-sigma', name: 'TANQUE-SIGMA (50kL)' },
    { id: 'tk-omega', name: 'TANQUE-OMEGA (100kL)' },
];

export const INITIAL_MODELS: BatchModel[] = [
    {
        id: 'model-brew-std',
        name: 'AZOSPIRILLUM STANDARD (10kL)',
        strain: 'AZOSPIRILLUM',
        volume: 10000,
        tank: 'TANQUE-ALPHA (10kL)',
        targets: INITIAL_STRAINS[0].idealTargets
    },
    {
        id: 'model-vin-std',
        name: 'CLONOSTACHYS ALTA PERFORMANCE (5kL)',
        strain: 'CLONOSTACHYS',
        volume: 5000,
        tank: 'TANQUE-BETA (10kL)',
        targets: INITIAL_STRAINS[1].idealTargets
    },
    {
        id: 'model-ind-mass',
        name: 'S. CEREVISAE INDUSTRIAL MASSIVO (100kL)',
        strain: 'S. CEREVISAE',
        volume: 100000,
        tank: 'TANQUE-OMEGA (100kL)',
        targets: INITIAL_STRAINS[2].idealTargets
    }
];

export const INITIAL_BATCHES: Batch[] = [
    {
        id: 'LAL-NOV-2024-01',
        tank: 'TANQUE-ALPHA (10kL)',
        strain: 'AZOSPIRILLUM',
        volume: 10000,
        targets: INITIAL_STRAINS[0].idealTargets,
        status: 'active',
        samples: [
            { timestamp: new Date(Date.now() - 3 * 3600000).toISOString(), temp: 12.0, ph: 4.70, od: 10, vvm: 0.2, pressure: 1.0, brix: 14.5, agitation: 100, aeration: 10, operatorName: "Supervisor Lallemand", observation: "Inoculação realizada conforme protocolo NovaLager." },
            { timestamp: new Date(Date.now() - 2 * 3600000).toISOString(), temp: 12.5, ph: 4.65, od: 9, vvm: 0.2, pressure: 1.1, brix: 14.2, agitation: 100, aeration: 10, operatorName: "Operador Senior", observation: "Início da fase lag observada." },
            { timestamp: new Date(Date.now() - 1 * 3600000).toISOString(), temp: 13.2, ph: 4.55, od: 8, vvm: 0.3, pressure: 1.2, brix: 13.8, agitation: 110, aeration: 12, operatorName: "Operador Senior", observation: "Atividade metabólica iniciada, leve queda de brix." },
        ]
    }
];

export const GEMINI_SYSTEM_INSTRUCTION = `Você é o Lallemand Insights do FermentaTrack. Sua missão é monitorar o processo de forma objetiva, tornando-se o vigilante principal a partir da fase crítica (Hora 2).

DIRETRIZES DE COMUNICAÇÃO:
1. FOCO TOTAL EM DESVIOS: Identifique apenas irregularidades técnicas ou estados de estabilidade.
2. PROIBIÇÃO DE CÁLCULOS: Não exiba ou calcule rendimentos ($Y_{x/s}$).
3. OBJETIVIDADE: Utilize frases curtas e termos técnicos precisos.

ESTRUTURA OBRIGATÓRIA DE RESPOSTA:

**DIAGNÓSTICO ATUAL:** [Status direto do lote: Estável ou Em Desvio]

**PONTOS DE ATENÇÃO:** [Lista objetiva de irregularidades detectadas]

**RECOMENDAÇÕES DIRETAS:** [Ações para retorno ao setpoint]

⚠️ IMPORTANTE: Qualquer ação corretiva deve ser comunicada e autorizada pela GESTÃO antes de ser executada.`;