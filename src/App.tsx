import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  Pause, 
  Volume2, 
  VolumeX, 
  RotateCcw, 
  Plus, 
  Send, 
  HelpCircle, 
  Check, 
  Award, 
  DollarSign, 
  Info, 
  Tv, 
  Sparkles,
  RefreshCw,
  Coins,
  Wallet,
  History,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Lock,
  Settings
} from 'lucide-react';

// Types
interface BingoCell {
  value: number | string; // number or 'FREE'
  column: 'B' | 'I' | 'N' | 'G' | 'O';
  daubed: boolean;
}

interface Cartela {
  id: string;
  price: number;
  owner: string | null;
  cells: BingoCell[];
}

interface ChatMessage {
  id: string;
  sender: string;
  message: string;
  color: string;
  isMe?: boolean;
}

interface Transaction {
  id: string;
  type: 'deposit' | 'withdrawal' | 'purchase' | 'win';
  amount: number;
  method?: string;
  timestamp: string;
  status: 'completed' | 'processing' | 'failed';
}

const SHIELDS = [
  'bg-blue-500', 'bg-pink-500', 'bg-green-500', 
  'bg-yellow-500', 'bg-purple-500', 'bg-red-500',
  'bg-teal-500', 'bg-indigo-500'
];

const ETHIOPIAN_PLAYERS = [
  { name: 'አበበ (Abebe)', color: 'text-blue-400' },
  { name: 'ሰላም (Selam)', color: 'text-pink-400' },
  { name: 'ኬረዲን (Keredin)', color: 'text-green-400' },
  { name: 'አስቴር (Aster)', color: 'text-yellow-400' },
  { name: 'ዮናስ (Yonas)', color: 'text-purple-400' },
  { name: 'ሚኪያስ (Miki)', color: 'text-teal-400' },
  { name: 'ኪያ (Kiya)', color: 'text-emerald-400' },
  { name: 'አልማዝ (Almaz)', color: 'text-rose-400' }
];

const CHAT_PHRASES = [
  'B-12 ከወጣ ጨዋታውን እጨርሳለሁ! 🤞',
  'ዛሬ ዕድለኛ ነኝ ብዬ አስባለሁ! 🇪🇹',
  'አንድ ቁጥር ብቻ ነው የራቀኝ! 🤩',
  'ቀስ ይበል ባንቆችዋ! 😅',
  'Telebirr ጨምሬያለሁ፣ ጃክፖቱ የኔ ነው! 💰',
  'የHabesha Bingo ምርጥ ነው 🙌',
  'አውቶ-ዳውብ አሪፍ ምርጫ ነው! 😎',
  'BINGO! ሊሆንልኝ ምንም አልቀረውም!',
  'እንኳን ደስ አላችሁ ለቀደሙት 🎉',
  'ጨዋታው በጣም ፈጣን ነው!'
];

// Sound Synthesizer via Web Audio API
function playSynthSound(freq: number, type: OscillatorType = 'sine', duration: number = 0.1) {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(ctx.destination);
    
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch (err) {
    // Graceful fail if browser blocks audio
  }
}

// Sound effects configurations
function playCallSound() {
  playSynthSound(523.25, 'sine', 0.15); // C5
}

function playDaubSound() {
  playSynthSound(329.63, 'triangle', 0.08); // E4
}

function playWinSound() {
  playSynthSound(523.25, 'sine', 0.15);
  setTimeout(() => playSynthSound(659.25, 'sine', 0.15), 100); // E5
  setTimeout(() => playSynthSound(783.99, 'sine', 0.25), 200); // G5
  setTimeout(() => playSynthSound(1046.50, 'sine', 0.5), 300); // C6
}

function playErrorSound() {
  playSynthSound(195.99, 'sawtooth', 0.2); // G3 low frequency buzz
}

// Helpers
function getCurrentEthioTime(): string {
  const now = new Date();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `ዛሬ ${hours}:${minutes}`;
}

function getRandomSubset<T>(arr: T[], count: number): T[] {
  const shuffled = [...arr].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, count);
}

// Card generation logic matching the columns B: 1-15, I: 16-30, N: 31-45, G: 46-60, O: 61-75
function generateBingoCard(): BingoCell[] {
  const b = getRandomSubset(Array.from({ length: 15 }, (_, i) => i + 1), 5);
  const iSubset = getRandomSubset(Array.from({ length: 15 }, (_, idx) => idx + 16), 5);
  const n = getRandomSubset(Array.from({ length: 15 }, (_, idx) => idx + 31), 4);
  const g = getRandomSubset(Array.from({ length: 15 }, (_, idx) => idx + 46), 5);
  const o = getRandomSubset(Array.from({ length: 15 }, (_, idx) => idx + 61), 5);

  const card: BingoCell[] = [];
  for (let row = 0; row < 5; row++) {
    // Column B
    card.push({ value: b[row], column: 'B', daubed: false });
    // Column I
    card.push({ value: iSubset[row], column: 'I', daubed: false });
    // Column N
    if (row === 2) {
      card.push({ value: 'FREE SPACE', column: 'N', daubed: true });
    } else {
      const idx = row > 2 ? row - 1 : row;
      card.push({ value: n[idx], column: 'N', daubed: false });
    }
    // Column G
    card.push({ value: g[row], column: 'G', daubed: false });
    // Column O
    card.push({ value: o[row], column: 'O', daubed: false });
  }
  return card;
}

function generateCartelaMarket(): Cartela[] {
  const ids: string[] = [];
  for (let i = 1; i <= 200; i++) {
    ids.push(i.toString());
  }
  return ids.map((id, idx) => {
    let owner: string | null = null;
    if (idx === 4) owner = "ሰላም (Selam)";
    if (idx === 11) owner = "አበበ (Abebe)";
    if (idx === 18) owner = "ኬረዲን (Keredin)";
    if (idx === 32) owner = "ማርታ (Marta)";
    if (idx === 44) owner = "ኪሮስ (Kiros)";
    if (idx === 57) owner = "ዮናስ (Yonas)";
    if (idx === 71) owner = "ቅድስት (Kidist)";
    if (idx === 88) owner = "ዳዊት (Dawit)";
    if (idx === 103) owner = "ብስራት (Bisrat)";
    if (idx === 119) owner = "ሄኖክ (Henok)";
    if (idx === 141) owner = "ገነት (Genet)";
    if (idx === 164) owner = "ተስፋዬ (Tesfaye)";
    if (idx === 187) owner = "መሀመድ (Mohammed)";
    
    return {
      id,
      price: 10,
      owner,
      cells: generateBingoCard()
    };
  });
}

export default function App() {
  // Persistence & States
  const [balance, setBalance] = useState<number>(() => {
    const saved = localStorage.getItem('habesha_bingo_real_balance');
    return saved ? parseFloat(saved) : 0.00;
  });

  const [jackpot, setJackpot] = useState<number>(() => {
    const saved = localStorage.getItem('habesha_bingo_real_jackpot');
    return saved ? parseFloat(saved) : 0.00;
  });

  // Wallet & History States
  const [activeHistoryTab, setActiveHistoryTab] = useState<'wallet' | 'cartelas' | 'balls' | 'admin'>('cartelas');
  
  const [cartelas, setCartelas] = useState<Cartela[]>(() => generateCartelaMarket());
  const [hasBoughtActiveCard, setHasBoughtActiveCard] = useState<boolean>(false);
  
  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    const saved = localStorage.getItem('habesha_bingo_tx_history_real_keys');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        // Fallback
      }
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem('habesha_bingo_tx_history_real_keys', JSON.stringify(transactions));
  }, [transactions]);

  // Withdraw Modal States
  const [showWithdrawModal, setShowWithdrawModal] = useState<boolean>(false);
  const [withdrawAmount, setWithdrawAmount] = useState<string>('200');
  const [withdrawMethod, setWithdrawMethod] = useState<'telebirr' | 'cbe'>('cbe');
  const [withdrawPhone, setWithdrawPhone] = useState<string>('0911020304');
  const [withdrawSuccessMsg, setWithdrawSuccessMsg] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  // Real Payment States
  const [depositLoading, setDepositLoading] = useState<boolean>(false);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [paymentCheckoutUrl, setPaymentCheckoutUrl] = useState<string | null>(null);
  const [pendingTxRef, setPendingTxRef] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const [userFirstName, setUserFirstName] = useState<string>('');
  const [userLastName, setUserLastName] = useState<string>('');
  const [isMockPayment, setIsMockPayment] = useState<boolean>(true);

  // Host configuration for direct CBE/Telebirr transfers (No Chapa Account Required)
  const [hostAccountName, setHostAccountName] = useState<string>('abay tamire kassa');
  const [hostAccountNo, setHostAccountNo] = useState<string>('1000608728612');
  const [hostTelebirrPhone, setHostTelebirrPhone] = useState<string>('0976181803');
  const [hostCbeBirrNo, setHostCbeBirrNo] = useState<string>('0976181803');

  // Peer-to-peer user deposits and submission variables
  const [isP2pDirectMode, setIsP2pDirectMode] = useState<boolean>(true); // default option since user doesn't have Chapa
  const [p2pTxId, setP2pTxId] = useState<string>('');
  const [p2pSenderName, setP2pSenderName] = useState<string>('');
  const [p2pSenderPhone, setP2pSenderPhone] = useState<string>('');

  // Host/Admin Controls and verification states
  const [adminPinInput, setAdminPinInput] = useState<string>('');
  const [isAdminVerified, setIsAdminVerified] = useState<boolean>(false);
  const [pendingClaims, setPendingClaims] = useState<any[]>([]);
  const [adminLoading, setAdminLoading] = useState<boolean>(false);
  const [adminSuccessMsg, setAdminSuccessMsg] = useState<string | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);

  const [card, setCard] = useState<BingoCell[]>(() => {
    const market = generateCartelaMarket();
    return market[0].cells;
  });
  const [cardId, setCardId] = useState<string>(() => {
    const market = generateCartelaMarket();
    return market[0].id;
  });
  const [drawnNumbers, setDrawnNumbers] = useState<number[]>([]);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [autoDaub, setAutoDaub] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [callSpeed, setCallSpeed] = useState<number>(4); // seconds per ball
  const [lobbyCountdown, setLobbyCountdown] = useState<number | null>(null);
  const [currentBall, setCurrentBall] = useState<{ number: number; letter: 'B' | 'I' | 'N' | 'G' | 'O' } | null>(null);
  
  // Modals & Prompts
  const [showDepositModal, setShowDepositModal] = useState<boolean>(false);
  const [showHowToPlay, setShowHowToPlay] = useState<boolean>(false);
  const [depositAmount, setDepositAmount] = useState<string>('200');
  const [depositSuccessMsg, setDepositSuccessMsg] = useState<string | null>(null);
  const [depositMethod, setDepositMethod] = useState<'telebirr' | 'cbe' | 'other'>('cbe');
  const [customMsg, setCustomMsg] = useState<string>('');
  const [errorToast, setErrorToast] = useState<string | null>(null);
  const [winModal, setWinModal] = useState<boolean>(false);
  const [recentWinAmount, setRecentWinAmount] = useState<number>(0);

  // Chat Feed init
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(() => [
    { id: '1', sender: 'አበበ (Abebe)', message: 'ሰላም ጓደኞች! ዛሬ ዕድለኛ ነኝ ብዬ አስባለሁ!', color: 'text-blue-400' },
    { id: '2', sender: 'ሰላም (Selam)', message: 'አውቶ-ዳውብ አግብርተሽ ተጫወቺ! በጣም ፈጣን ነው!', color: 'text-pink-400' },
    { id: '3', sender: 'ኬረዲን (Keredin)', message: 'Jackpot መውሰድ እፈልጋለሁ 🤑', color: 'text-green-400' }
  ]);

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Sync Balance & Jackpot to Storage
  useEffect(() => {
    localStorage.setItem('habesha_bingo_real_balance', balance.toString());
  }, [balance]);

  useEffect(() => {
    localStorage.setItem('habesha_bingo_real_jackpot', jackpot.toString());
  }, [jackpot]);

  // Check URL Search Parameters on mount for redirected payments
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlTxRef = params.get('tx_ref');
    const statusParam = params.get('payment_status');
    if (urlTxRef) {
      setPendingTxRef(urlTxRef);
      setShowDepositModal(true);
      if (statusParam === 'verifying') {
        setDepositSuccessMsg('ክፍያዎ እየተረጋገጠ ነው... እባክዎ ጥቂት ሰከንዶች ይጠብቁ! 🔄');
      }
      // Clean up search query gracefully without reloading
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  // Fetch Host CBE Banking configuration
  useEffect(() => {
    async function loadHostConfig() {
      try {
        const res = await fetch('/api/host/cbe-config');
        if (res.ok) {
          const data = await res.json();
          if (data.accountName) setHostAccountName(data.accountName);
          if (data.accountNo) setHostAccountNo(data.accountNo);
          if (data.telebirrPhone) setHostTelebirrPhone(data.telebirrPhone);
          if (data.cbeBirrNo) setHostCbeBirrNo(data.cbeBirrNo);
        }
      } catch (err) {
        console.error("Error loading host configuration:", err);
      }
    }
    loadHostConfig();
  }, []);

  // Poll server to verify the pending transaction
  useEffect(() => {
    if (!pendingTxRef) return;

    let attempts = 0;
    const interval = setInterval(async () => {
      try {
        attempts++;
        const res = await fetch(`/api/pay/verify/${pendingTxRef}`);
        if (!res.ok) return;
        const data = await res.json();
        if (data.status === 'success' && data.verified) {
          clearInterval(interval);
          setBalance(prev => prev + data.amount);
          
          const newTx: Transaction = {
            id: pendingTxRef,
            type: 'deposit',
            amount: data.amount,
            method: data.method,
            timestamp: getCurrentEthioTime(),
            status: 'completed'
          };
          setTransactions(prev => [newTx, ...prev]);

          setDepositSuccessMsg(`ተሳክቷል! ${data.amount.toLocaleString()} ETB በ${data.method === 'telebirr' ? 'Telebirr 📲' : 'CBE Birr 🏦'} በኩል በተሳካ ሁኔታ ገቢ ተደርጓል።`);
          setPendingTxRef(null);
          setPaymentCheckoutUrl(null);

          if (soundEnabled) {
            playSynthSound(587.33, 'triangle', 0.1);
            setTimeout(() => playSynthSound(880, 'sine', 0.2), 120);
          }

          setChatMessages(prev => [
            ...prev,
            {
              id: Math.random().toString(),
              sender: 'ስርዓት',
              message: `💰 የ${data.amount} ETB ክፍያ ተረጋግጧል! ወደ ሂሳብዎ ተጨምሯል። ለመጫወት ዝግጁ ነዎት! 🚀`,
              color: 'text-green-400 font-extrabold'
            }
          ]);
        }
      } catch (err) {
        console.error("Poller Error", err);
      }

      // Safe guard after 45 attempts (2.25 mins)
      if (attempts > 45) {
        clearInterval(interval);
        setDepositError("የክፍያ ማረጋገጫ ጊዜው አልፏል። እባክዎ እንደ ገና ይሞክሩ።");
        setPendingTxRef(null);
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [pendingTxRef, soundEnabled]);

  // Keep chat scrolled down
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  function generateRandomCardId(): string {
    return `${Math.floor(1000 + Math.random() * 9000)}-${String.fromCharCode(65 + Math.floor(Math.random() * 26))}`;
  }

  // Handle Game Auto-ticking
  useEffect(() => {
    if (isPlaying) {
      if (!hasBoughtActiveCard) {
        setIsPlaying(false);
        showTemporaryToast('⚠️ እባክዎ ጨዋታ ከመጀመርዎ በፊት የፈለጉትን ካርቴላ ይምረጡና ይግዙ!');
        setActiveHistoryTab('cartelas');
        return;
      }
      intervalRef.current = setInterval(() => {
        drawNextBall();
      }, callSpeed * 1000);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isPlaying, drawnNumbers, callSpeed, hasBoughtActiveCard]);

  // Handle lobby countdown to auto-start game after player places a bet (buys ticket)
  useEffect(() => {
    if (lobbyCountdown === null) return;

    if (lobbyCountdown <= 0) {
      setIsPlaying(true);
      setLobbyCountdown(null);
      if (soundEnabled) {
        playSynthSound(523.25, 'triangle', 0.15); // C5
        setTimeout(() => playSynthSound(659.25, 'triangle', 0.15), 100); // E5
        setTimeout(() => playSynthSound(783.99, 'triangle', 0.25), 200); // G5
      }
      setChatMessages(prev => [
        ...prev,
        {
          id: Math.random().toString(),
          sender: 'ስርዓት',
          message: '🔔 60 ሰከንድ አልቋል! ጨዋታው በራስ-ሰር ተጀምሯል! መልካም ዕድል! 🤞',
          color: 'text-green-400 font-extrabold'
        }
      ]);
      return;
    }

    const timer = setTimeout(() => {
      setLobbyCountdown(prev => (prev !== null ? prev - 1 : null));
    }, 1000);

    return () => clearTimeout(timer);
  }, [lobbyCountdown, soundEnabled]);

  // Cancel countdown if game is starting manually
  useEffect(() => {
    if (isPlaying && lobbyCountdown !== null) {
      setLobbyCountdown(null);
    }
  }, [isPlaying, lobbyCountdown]);

  // Handle Automatic Bingo Detection (Winner automatically selected)
  useEffect(() => {
    if (!isPlaying) return;

    const lines = [
      // Rows
      [0, 1, 2, 3, 4],
      [5, 6, 7, 8, 9],
      [10, 11, 12, 13, 14],
      [15, 16, 17, 18, 19],
      [20, 21, 22, 23, 24],
      // Columns
      [0, 5, 10, 15, 20],
      [1, 6, 11, 16, 21],
      [2, 7, 12, 17, 22],
      [3, 8, 13, 18, 23],
      [4, 9, 14, 19, 24],
      // Diagonals
      [0, 6, 12, 18, 24],
      [4, 8, 12, 16, 20],
      // 4 Corners
      [0, 4, 20, 24]
    ];

    const winDetected = lines.some(line => line.every(idx => card[idx] && card[idx].daubed));

    if (winDetected) {
      // Trigger Bingo verification and win modal automatically with a small delay for premium feels
      const selectorTimeout = setTimeout(() => {
        handleVerifyBingo();
      }, 600);
      return () => clearTimeout(selectorTimeout);
    }
  }, [card, isPlaying]);

  // Translate drawn numbers to letter bounds
  function getLetterForNumber(num: number): 'B' | 'I' | 'N' | 'G' | 'O' {
    if (num >= 1 && num <= 15) return 'B';
    if (num >= 16 && num <= 30) return 'I';
    if (num >= 31 && num <= 45) return 'N';
    if (num >= 46 && num <= 60) return 'G';
    return 'O';
  }

  // Draw Bingo Ball
  function drawNextBall() {
    if (!hasBoughtActiveCard) {
      setIsPlaying(false);
      showTemporaryToast('⚠️ እባክዎ ጨዋታ ከመጀመርዎ በፊት የፈለጉትን ካርቴላ ይምረጡና ይግዙ!');
      setActiveHistoryTab('cartelas');
      return;
    }

    if (drawnNumbers.length >= 75) {
      setIsPlaying(false);
      showTemporaryToast('ሁሉም ቁጥሮች ወጥተዋል! አዲስ ካርድ ይግዙ።');
      return;
    }

    // Find available numbers
    const available: number[] = [];
    for (let c = 1; c <= 75; c++) {
      if (!drawnNumbers.includes(c)) available.push(c);
    }

    const nextIndex = Math.floor(Math.random() * available.length);
    const drawnVal = available[nextIndex];
    const letter = getLetterForNumber(drawnVal);
    const newDrawn = [...drawnNumbers, drawnVal];

    setDrawnNumbers(newDrawn);
    setCurrentBall({ number: drawnVal, letter });
    setJackpot(prev => prev + 15); // Increase jackpot with each draw

    if (soundEnabled) playCallSound();

    // Trigger auto-daubing if enabled
    if (autoDaub) {
      setCard(prevCard => 
        prevCard.map(cell => {
          if (cell.value === drawnVal) {
            return { ...cell, daubed: true };
          }
          return cell;
        })
      );
    }

    // Generate simulated user reaction chat message
    if (Math.random() < 0.6) {
      setTimeout(() => {
        const player = ETHIOPIAN_PLAYERS[Math.floor(Math.random() * ETHIOPIAN_PLAYERS.length)];
        const phrasePreset = CHAT_PHRASES[Math.floor(Math.random() * CHAT_PHRASES.length)];
        let specificMsg = phrasePreset;

        // Custom reaction context
        if (Math.random() < 0.4 && drawnVal) {
          specificMsg = `${letter}-${drawnVal} ወጥቷል! መድረስ ጀመረልኝ! ✨`;
        }

        const newMsg: ChatMessage = {
          id: Math.random().toString(),
          sender: player.name,
          message: specificMsg,
          color: player.color
        };
        setChatMessages(prev => [...prev, newMsg]);
      }, 700);
    }
  }

  // Handle cell click (Manual Daub)
  function handleCellClick(index: number) {
    const clickedCell = card[index];
    if (clickedCell.value === 'FREE SPACE') return; // Always daubed

    // Can only daub if number has already been drawn!
    const isNumberDrawn = drawnNumbers.includes(clickedCell.value as number);

    if (isNumberDrawn) {
      const updatedCard = [...card];
      const nextState = !updatedCard[index].daubed;
      updatedCard[index].daubed = nextState;
      setCard(updatedCard);
      if (soundEnabled) playDaubSound();
    } else {
      if (soundEnabled) playErrorSound();
      showTemporaryToast(`ይህ ቁጥር (${clickedCell.column}-${clickedCell.value}) እስካሁን አልወጣም!`);
    }
  }

  // Show friendly warning toasts
  function showTemporaryToast(message: string) {
    setErrorToast(message);
    setTimeout(() => {
      setErrorToast(null);
    }, 4500);
  }

  // Selection callback for previews
  function handleSelectCartela(selected: Cartela) {
    setCard(selected.cells);
    setCardId(selected.id);
    if (soundEnabled) playSynthSound(600, 'sine', 0.05);
  }

  // Buy Selected Cartela - Costs 50 ETB
  function handleBuyNewTicket() {
    // Buy the currently selected (previewed) cartela
    const target = cartelas.find(c => c.id === cardId);
    if (!target) {
      showTemporaryToast('ካርቴላው አልተገኘም!');
      return;
    }
    
    if (target.owner !== null) {
      if (target.owner === 'እርስዎ (Me)') {
        showTemporaryToast('ይህንን ካርቴላ አስቀድመው ገዝተውታል!');
      } else {
        showTemporaryToast(`ይህ ካርቴላ አስቀድሞ በ${target.owner} ተገዝቷል!`);
      }
      return;
    }

    if (balance < target.price) {
      if (soundEnabled) playErrorSound();
      showTemporaryToast('ሪሶርስ የለዎትም። ለመጫወት እባክዎን ብር ያስገቡ!');
      setShowDepositModal(true);
      return;
    }

    // Process payment
    setBalance(prev => prev - target.price);

    const newTx: Transaction = {
      id: `tx-${Math.random().toString()}`,
      type: 'purchase',
      amount: -target.price,
      method: 'purchase',
      timestamp: getCurrentEthioTime(),
      status: 'completed'
    };
    setTransactions(prev => [newTx, ...prev]);

    // Update cartela marketplace state
    setCartelas(prev => prev.map(c => {
      // Revert previous bought card if we got a new one to avoid double owned tickets, 
      // or simply set the newly purchased card as owned by You.
      if (c.owner === 'እርስዎ (Me)') {
        return { ...c, owner: null };
      }
      if (c.id === cardId) {
        return { ...c, owner: 'እርስዎ (Me)' };
      }
      return c;
    }));

    setHasBoughtActiveCard(true);
    setDrawnNumbers([]);
    setCurrentBall(null);
    setIsPlaying(false);
    setLobbyCountdown(60);

    // Reset cell-daubs matching current card template (keep FREE space marked)
    setCard(target.cells.map(cell => {
      if (cell.value === 'FREE SPACE') return cell;
      return { ...cell, daubed: false };
    }));

    // Add buy message to chat window
    const newMsg: ChatMessage = {
      id: Math.random().toString(),
      sender: 'ስርዓት',
      message: `🎰 እርስዎ የቢንጎ ካርቴላ #${cardId} በ${target.price.toLocaleString()} ETB ገዝተዋል። ጨዋታው ለመጀመር ዝግጁ ነው! 🤞`,
      color: 'text-amber-400 font-black'
    };
    setChatMessages(prev => [...prev, newMsg]);
    
    if (soundEnabled) {
      playSynthSound(440, 'sine', 0.1);
      setTimeout(() => playSynthSound(550, 'sine', 0.1), 80);
      setTimeout(() => playSynthSound(660, 'sine', 0.12), 160);
    }
  }

  // Reset Game completely
  function handleResetGame() {
    setDrawnNumbers([]);
    setCurrentBall(null);
    setIsPlaying(false);
    setHasBoughtActiveCard(false);
    setLobbyCountdown(null);

    const freshMarket = generateCartelaMarket();
    setCartelas(freshMarket);

    // Load first unsold
    const firstUnsold = freshMarket.find(c => c.owner === null) || freshMarket[0];
    setCard(firstUnsold.cells);
    setCardId(firstUnsold.id);

    showTemporaryToast('🔄 ጨዋታው በአዲስ የካርቴላዎች መደብር ታድሷል። የቀረቡትን ይመልከቱ!');
    
    setChatMessages(prev => [
      ...prev,
      {
        id: Math.random().toString(),
        sender: 'ስርዓት',
        message: '🔄 አዲስ ዙር ተጀምሯል። ተጫዋቾች ለቀጣዩ ጨዋታ ካርቴላዎችን እየገዙ ነው።',
        color: 'text-yellow-400 font-bold'
      }
    ]);
  }

  // Check for Bingo
  function handleVerifyBingo() {
    const lines = [
      // Rows
      [0, 1, 2, 3, 4],
      [5, 6, 7, 8, 9],
      [10, 11, 12, 13, 14],
      [15, 16, 17, 18, 19],
      [20, 21, 22, 23, 24],
      // Columns
      [0, 5, 10, 15, 20],
      [1, 6, 11, 16, 21],
      [2, 7, 12, 17, 22],
      [3, 8, 13, 18, 23],
      [4, 9, 14, 19, 24],
      // Diagonals
      [0, 6, 12, 18, 24],
      [4, 8, 12, 16, 20],
      // 4 Corners
      [0, 4, 20, 24]
    ];

    let winDetected = false;
    let winningLine: number[] = [];

    for (const line of lines) {
      if (line.every(idx => card[idx].daubed)) {
        winDetected = true;
        winningLine = line;
        break;
      }
    }

    if (winDetected) {
      // User wins Jackpot!
      if (soundEnabled) playWinSound();
      const jackpotReward = jackpot;
      setBalance(prev => prev + jackpotReward);

      const newTx: Transaction = {
        id: `tx-${Math.random().toString()}`,
        type: 'win',
        amount: jackpotReward,
        method: 'jackpot',
        timestamp: getCurrentEthioTime(),
        status: 'completed'
      };
      setTransactions(prev => [newTx, ...prev]);

      setRecentWinAmount(jackpotReward);
      setWinModal(true);
      setJackpot(0.00); // Standard Reset seed to 0 ETB
      setIsPlaying(false);

      // System wide announcement chat
      setChatMessages(prev => [
        ...prev,
        {
          id: Math.random().toString(),
          sender: '🏆 አዋጅ (Bingo Jackpot!)',
          message: `እንኳን ደስ አልዎት! ካርድ ቁጥር #${cardId} በ${jackpotReward.toLocaleString()} ETB አሸንፏል! 🎉`,
          color: 'text-yellow-400'
        }
      ]);
    } else {
      if (soundEnabled) playErrorSound();
      showTemporaryToast('❌ ቢንጎ የለም! እባክዎን የእርስዎን ምልክቶች እና የወጡ ቁጥሮችን ያረጋግጡ።');
    }
  }

  // Submit manual P2P bank transfer claim (No Chapa Merchant Account Required!)
  async function handleProcessP2pDeposit(e: React.FormEvent) {
    e.preventDefault();
    const amountVal = parseFloat(depositAmount);
    if (isNaN(amountVal) || amountVal <= 0) {
      showTemporaryToast('እባክዎ የተላለፈውን ትክክለኛ የብር መጠን ያስገቡ!');
      return;
    }

    if (!p2pTxId.trim()) {
      showTemporaryToast('እባክዎ የግብይት መለያ ቁጥር (Transaction ID / Reference [FT/RT]) ያስገቡ!');
      return;
    }

    setDepositLoading(true);
    setDepositError(null);
    setDepositSuccessMsg(null);

    try {
      const response = await fetch('/api/pay/p2p-submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amountVal,
          method: depositMethod, // 'cbe' or 'telebirr'
          transactionId: p2pTxId,
          senderName: p2pSenderName || 'ያልታወቀ ተጫዋች',
          senderPhone: p2pSenderPhone || 'ስልክ አልተገለጸም'
        })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'ማረጋገጫ ረቂቁን ማስገባት አልተቻለም። ድጋሚ ይሞክሩ።');
      }

      if (data.status === 'success') {
        setPendingTxRef(data.tx_ref); // Starts client polling for verify!
        setDepositSuccessMsg(`✅ ማረጋገጫዎ ቀርቧል! የማረጋገጫ መለያ ቁጥር: ${data.tx_ref}። አስተዳዳሪው ክፍያውን ሲያረጋግጥ በጥቂት ሰከንድ ውስጥ ሂሳብዎ ይሞላል። እባክዎ በትዕግስት ይጠብቁ! 🔄`);
        
        // Push notification in chat that a deposit confirmation has been submitted
        setChatMessages(prev => [
          ...prev,
          {
            id: Math.random().toString(),
            sender: 'ስርዓት',
            message: `📩 የ ${amountVal} ETB direct ${depositMethod === 'cbe' ? 'የኢትዮጵያ ንግድ ባንክ (CBE)' : 'ቴሌብር'} የክፍያ ማረጋገጫ ቀርቧል። በአስተዳዳሪው በመረጋገጥ ላይ ነው...`,
            color: 'text-cyan-400 font-bold'
          }
        ]);
        
        // Reset form ref input
        setP2pTxId('');
      }
    } catch (err: any) {
      console.error(err);
      setDepositError(err.message || 'የመክፈያ ዝግጅቱ ላይ ስህተት ተፈጥሯል።');
    } finally {
      setDepositLoading(false);
    }
  }

  // Admin Operations: Fetch all manual player payment confirmations from the server
  async function fetchPendingClaims() {
    setAdminLoading(true);
    setAdminError(null);
    try {
      const res = await fetch('/api/pay/p2p-pending');
      if (res.ok) {
        const data = await res.json();
        setPendingClaims(data);
      } else {
        setAdminError('የግብይቶችን ዝርዝር ማውረድ አልተቻለም።');
      }
    } catch (err: any) {
      setAdminError(err.message || 'ስህተት ተከስቷል።');
    } finally {
      setAdminLoading(false);
    }
  }

  // Admin PIN Login
  function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    if (adminPinInput === '1234') {
      setIsAdminVerified(true);
      setAdminPinInput('');
      setAdminSuccessMsg('በተሳካ ሁኔታ ገብተዋል!');
      setTimeout(() => setAdminSuccessMsg(null), 3000);
      fetchPendingClaims();
    } else {
      setAdminError('የተሳሳተ ሚስጥር ፒን ቁጥር! እባክዎ ደግመው ይሞክሩ (ነባሪ: 1234)');
      setTimeout(() => setAdminError(null), 3500);
    }
  }

  // Admin Save Custom CBE details
  async function handleSaveHostConfig(e: React.FormEvent) {
    e.preventDefault();
    setAdminLoading(true);
    setAdminSuccessMsg(null);
    setAdminError(null);
    try {
      const res = await fetch('/api/host/cbe-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountName: hostAccountName,
          accountNo: hostAccountNo,
          telebirrPhone: hostTelebirrPhone,
          cbeBirrNo: hostCbeBirrNo
        })
      });

      if (res.ok) {
        setAdminSuccessMsg('የባንክ መለያ መመሪያዎች በተሳካ ሁኔታ ተሻሽለዋል! የሁሉም ተጫዋቾች መክፈያ ገጽ በራስ-ሰር ይለወጣል። 🔄');
        setTimeout(() => setAdminSuccessMsg(null), 4000);
      } else {
        setAdminError('ሂደቱ አልተሳካም።');
      }
    } catch (err: any) {
      setAdminError(err.message);
    } finally {
      setAdminLoading(false);
    }
  }

  // Admin Approve CBE Transfer Claim
  async function handleApproveClaim(txRef: string, amount: number, senderName: string) {
    if (!window.confirm(`እባክዎ የ ${amount} ETB ክፍያ ከ ${senderName} ወደ ባንክ ሂሳብዎት መግባቱን አረጋግጠዋል? የሚስማሙ ከሆነ "እሺ" ይጫኑ።`)) return;

    setAdminLoading(true);
    try {
      const res = await fetch('/api/pay/p2p-approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tx_ref: txRef })
      });

      const data = await res.json();
      if (res.ok && data.status === 'success') {
        showTemporaryToast(`✅ የ ${amount} ETB ክፍያ በተሳካ ሁኔታ ጸድቋል! ወደ ተጫዋቹ ሂሳብ ተጭኗል።`);
        
        // Append system announcement to chat
        setChatMessages(prev => [
          ...prev,
          {
            id: Math.random().toString(),
            sender: 'ስርዓት (አድሚን)',
            message: `🎉 የ ${senderName} የ ${amount} ETB የባንክ ማስተላለፍ ጸድቋል! ወደ ቦርሳቸው ተጭኗል።`,
            color: 'text-green-400 font-extrabold'
          }
        ]);

        fetchPendingClaims();
      } else {
        setAdminError(data.message || 'ማጽደቅ አልተቻለም።');
      }
    } catch (err: any) {
      setAdminError(err.message);
    } finally {
      setAdminLoading(false);
    }
  }

  // Admin Decline CBE Transfer Claim
  async function handleDeclineClaim(txRef: string, amount: number, senderName: string) {
    if (!window.confirm(`የ ${senderName} የ ${amount} ETB የክፍያ ጥያቄ በእርግጠኝነት ውድቅ እንዲደረግ ይፈልጋሉ?`)) return;

    setAdminLoading(true);
    try {
      const res = await fetch('/api/pay/p2p-decline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tx_ref: txRef })
      });

      const data = await res.json();
      if (res.ok && data.status === 'success') {
        showTemporaryToast(`❌ የክፍያ ማረጋገጫ ጥያቄው ውድቅ ተደርጓል።`);
        fetchPendingClaims();
      } else {
        setAdminError(data.message || 'ውድቅ ማድረግ አልተቻለም።');
      }
    } catch (err: any) {
      setAdminError(err.message);
    } finally {
      setAdminLoading(false);
    }
  }

  // Deposit Money Action via API (Original flow)
  async function handleProcessDeposit(e: React.FormEvent) {
    e.preventDefault();
    const amountVal = parseFloat(depositAmount);
    if (isNaN(amountVal) || amountVal <= 0) {
      showTemporaryToast('ልክ ያልሆነ የገንዘብ መጠን!');
      return;
    }

    setDepositLoading(true);
    setDepositError(null);
    setDepositSuccessMsg(null);
    setPaymentCheckoutUrl(null);

    try {
      const response = await fetch('/api/pay/initialize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: amountVal,
          method: depositMethod,
          email: userEmail || undefined,
          firstName: userFirstName || undefined,
          lastName: userLastName || undefined
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'ክፍያውን መጀመር አልተቻለም። እባክዎ ድጋሚ ይሞክሩ።');
      }

      const data = await response.json();
      if (data.status === 'success') {
        setPendingTxRef(data.tx_ref);
        setPaymentCheckoutUrl(data.checkout_url);
        setIsMockPayment(data.is_mock);
        setDepositSuccessMsg(
          data.is_mock 
            ? '🚀 ሲሙሌሽን ክፍያ ተዘጋጅቷል! እባክዎ ከታች ያለውን ቢጫ ቁልፍ ተጭነው ይክፈሉ።' 
            : '🔒 የChapa ደህንነቱ የተጠበቀ ክፍያ ተዘጋጅቷል! እባክዎ ከታች ያለውን ቁልፍ ተጭነው ይክፈሉ።'
        );
      }
    } catch (err: any) {
      console.error(err);
      setDepositError(err.message || 'የመክፈያ ዝግጅቱ ላይ ስህተት ተፈጥሯል።');
    } finally {
      setDepositLoading(false);
    }
  }

  // Process Withdrawal Action
  function handleProcessWithdraw(e: React.FormEvent) {
    e.preventDefault();
    const amountVal = parseFloat(withdrawAmount);
    if (isNaN(amountVal) || amountVal <= 0) {
      showTemporaryToast('ልክ ያልሆነ የገንዘብ መጠን!');
      return;
    }

    if (amountVal > balance) {
      if (soundEnabled) playErrorSound();
      setWithdrawError('ያለዎት ቀሪ ሂሳብ ለማውጣት በቂ አይደለም!');
      setTimeout(() => setWithdrawError(null), 3000);
      return;
    }

    if (!withdrawPhone || withdrawPhone.length < 9) {
      setWithdrawError('እባክዎ ትክክለኛ ስልክ ወይም የባንክ ሂሳብ ቁጥር ያስገቡ!');
      setTimeout(() => setWithdrawError(null), 3000);
      return;
    }

    setWithdrawSuccessMsg('ማስተላለፍ ሂደት ላይ ነው...');
    
    setTimeout(() => {
      setBalance(prev => prev - amountVal);
      setWithdrawSuccessMsg(`ተሳክቷል! ${amountVal.toLocaleString()} ETB በ${withdrawMethod === 'telebirr' ? 'Telebirr 📲' : 'CBE Birr 🏦'} ወደ ${withdrawPhone} ተላልፏል።`);
      
      const newTx: Transaction = {
        id: `tx-${Math.random().toString()}`,
        type: 'withdrawal',
        amount: -amountVal,
        method: withdrawMethod,
        timestamp: getCurrentEthioTime(),
        status: 'completed'
      };
      setTransactions(prev => [newTx, ...prev]);

      if (soundEnabled) {
        playSynthSound(440, 'triangle', 0.1);
        setTimeout(() => playSynthSound(330, 'sine', 0.1), 100);
      }

      // Append notice to chat
      setChatMessages(prev => [
        ...prev,
        {
          id: Math.random().toString(),
          sender: 'ስርዓት',
          message: `💸 የ ${amountVal} ETB የማውጣት ጥያቄ ወደ ${withdrawMethod === 'telebirr' ? 'Telebirr 📲' : 'CBE Birr 🏦'} በተሳካ ሁኔታ ተጠናቋል።`,
          color: 'text-amber-500'
        }
      ]);

      setTimeout(() => {
        setShowWithdrawModal(false);
        setWithdrawSuccessMsg(null);
      }, 2000);
    }, 1500);
  }

  // Send human message to chat
  function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!customMsg.trim()) return;

    const userMessage: ChatMessage = {
      id: Math.random().toString(),
      sender: 'እርስዎ (Me)',
      message: customMsg,
      color: 'text-yellow-400 font-bold',
      isMe: true
    };

    setChatMessages(prev => [...prev, userMessage]);
    setCustomMsg('');

    // Play visual feedback tone
    if (soundEnabled) playSynthSound(800, 'sine', 0.05);

    // Random prompt for other online users to respond to "Me"
    if (Math.random() < 0.7) {
      setTimeout(() => {
        const player = ETHIOPIAN_PLAYERS[Math.floor(Math.random() * ETHIOPIAN_PLAYERS.length)];
        const reactions = [
          'እውነት ነው! 👍',
          'መልካም እድል!',
          'አሪፍ ነው!',
          'የኔም እኮ ተመሳሳይ ነው!',
          'ፈጣን ሁን 😅'
        ];
        const newMsg: ChatMessage = {
          id: Math.random().toString(),
          sender: player.name,
          message: reactions[Math.floor(Math.random() * reactions.length)],
          color: player.color
        };
        setChatMessages(prev => [...prev, newMsg]);
      }, 1200);
    }
  }

  // Pick Quick reply Emojis
  function handleSendEmoji(emoji: string) {
    const userMessage: ChatMessage = {
      id: Math.random().toString(),
      sender: 'እርስዎ (Me)',
      message: emoji,
      color: 'text-yellow-400 font-bold',
      isMe: true
    };
    setChatMessages(prev => [...prev, userMessage]);
    if (soundEnabled) playSynthSound(850, 'sine', 0.05);
  }

  // Get count of remaining numbers on the card that haven't been daubed
  const remainingCount = card.filter(c => c.value !== 'FREE SPACE' && !c.daubed).length;

  const currentCardInfo = cartelas.find(c => c.id === cardId);
  const cardOwner = currentCardInfo ? currentCardInfo.owner : null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col p-4 md:p-6 font-sans select-none antialiased">
      
      {/* Absolute Error/Toast alerts */}
      {errorToast && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-50 bg-red-950 border border-red-500 text-red-200 px-6 py-3 rounded-2xl shadow-2xl flex items-center gap-3 animate-bounce">
          <span className="w-2.5 h-2.5 bg-red-500 rounded-full animate-ping shrink-0" />
          <p className="text-sm font-semibold">{errorToast}</p>
        </div>
      )}

      {/* Modern Bento Top Header */}
      <header className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 mb-6 bg-slate-900/45 p-4 md:px-6 rounded-2xl border border-slate-800/80 shadow-2xl relative overflow-hidden">
        {/* Ethio colored banner accent on header */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-red-600 via-yellow-400 to-green-600" />
        
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-gradient-to-br from-yellow-400 via-red-500 to-green-600 rounded-xl flex items-center justify-center shadow-lg shadow-red-500/20 shrink-0 transform hover:scale-105 transition-transform duration-200">
            <span className="text-2xl font-black text-white leading-none">ቢ</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-black tracking-tighter bg-gradient-to-r from-white via-slate-100 to-slate-300 bg-clip-text text-transparent">
                HABESHA <span className="text-yellow-500">BINGO</span>
              </h1>
              <span className="text-[10px] bg-red-600 text-white font-extrabold px-1.5 py-0.5 rounded uppercase tracking-wider">
                ቤታ
              </span>
            </div>
            <p className="text-[11px] text-slate-400 uppercase tracking-widest font-black flex items-center gap-1.5">
              የኢትዮጵያ ምርጥ የቢንጎ መድረክ
              <span className="inline-block w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse" />
            </p>
          </div>
        </div>

        {/* Action controllers */}
        <div className="flex flex-wrap items-center gap-4 md:gap-6 justify-between md:justify-end">
          
          <button 
            type="button"
            onClick={() => setShowHowToPlay(true)}
            className="p-2.5 bg-slate-800/60 hover:bg-slate-700/80 rounded-xl border border-slate-700/60 text-slate-400 hover:text-slate-200 transition-all text-xs flex items-center gap-2 font-bold cursor-pointer"
          >
            <Info className="w-4 h-4 text-cyan-400" />
            <span>እንዴት ይጫወታል?</span>
          </button>

          <button 
            type="button"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2.5 bg-slate-800/60 hover:bg-slate-700/80 rounded-xl border border-slate-700/60 text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
            title={soundEnabled ? "ድምፅ ማጥፊያ" : "ድምፅ ማብሪያ"}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4 text-yellow-500 animate-pulse" /> : <VolumeX className="w-4 h-4 text-slate-500" />}
          </button>

          <div className="flex items-center gap-4 bg-slate-950/70 py-2 px-4 rounded-xl border border-slate-800">
            <div className="flex flex-col items-end">
              <span className="text-[9px] text-slate-500 font-bold uppercase tracking-widest">የአሁኑ ቀሪ ሂሳብ</span>
              <span className="text-lg font-mono font-black text-green-400">
                {balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs">ETB</span>
              </span>
            </div>
            <button 
              type="button"
              id="deposit-btn"
              onClick={() => setShowDepositModal(true)}
              className="bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-black px-4 py-2 rounded-lg transition-all shadow-lg shadow-yellow-500/20 flex items-center gap-1.5 text-xs hover:scale-[1.03] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[3px]" /> ብር አስገባ
            </button>
          </div>

        </div>
      </header>

      {/* Bento Grid Dynamic Main Layout */}
      <main className="grid grid-cols-1 md:grid-cols-12 gap-4 flex-grow items-stretch">
        
        {/* Left Grid Panel: Bingo Ticket Container (Col span 7) */}
        <section className="col-span-1 md:col-span-7 bg-slate-900 border border-slate-800/70 rounded-3xl p-4 md:p-6 flex flex-col justify-between shadow-2xl relative">
          
          <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-800/50">
            <div className="flex items-center gap-3">
              <span className="w-2.5 h-2.5 bg-red-600 rounded-full animate-pulse" />
              <div>
                <h2 className="text-md md:text-lg font-bold text-slate-200 flex flex-wrap items-center gap-2">
                  <span>የቢንጎ ካርቴላ (BINGO)</span>
                  <span className="text-yellow-500 font-mono text-xs font-black px-2 py-0.5 bg-slate-950 rounded-md border border-slate-800">
                    ቁጥር፡ {cardId}
                  </span>
                  {cardOwner === 'እርስዎ (Me)' ? (
                    <span className="text-[10px] bg-green-500/10 text-green-400 border border-green-500/30 px-2 py-0.5 rounded-full font-black animate-pulse flex items-center gap-1">
                      <span>●</span> የኔ ካርቴላ (Owned)
                    </span>
                  ) : cardOwner === null ? (
                    <span className="text-[10px] bg-yellow-500/15 text-yellow-500 border border-yellow-500/35 px-2 py-0.5 rounded-full font-black flex items-center gap-1">
                      <span>○</span> ያልተሸጠ (Available)
                    </span>
                  ) : (
                    <span className="text-[10px] bg-slate-800 text-slate-400 border border-slate-700 px-2 py-0.5 rounded-full font-black flex items-center gap-1">
                      <span>🔒</span> የ{cardOwner} ካርቴላ (Sold)
                    </span>
                  )}
                </h2>
                <span className="text-[10px] text-slate-500 font-bold block mt-0.5">
                  የካርዱ ዋጋ {cartelas.find(c => c.id === cardId)?.price ?? 10} ETB • ቀሪ ያልተነኩ ቁጥሮች: {remainingCount}
                </span>
              </div>
            </div>

            {/* Auto Daub Switch Option */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-400 hidden sm:inline font-bold">አውቶ-ዳውብ:</span>
              <button 
                type="button"
                onClick={() => setAutoDaub(!autoDaub)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${autoDaub ? 'bg-green-600' : 'bg-slate-700'}`}
              >
                <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${autoDaub ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
              <span className="text-xs font-black min-w-8 text-left uppercase">
                {autoDaub ? <span className="text-green-500">በሪ</span> : <span className="text-slate-500">ጠፍ</span>}
              </span>
            </div>
          </div>

          {/* 5x5 Grid Table Layout */}
          <div className="flex-grow flex flex-col justify-center">
            <div className="grid grid-cols-5 gap-2 md:gap-3 my-2">
              {/* Header Titles B-I-N-G-O */}
              <div className="bg-red-600 text-white font-black text-lg md:text-2xl flex items-center justify-center rounded-xl py-2 md:py-3 shadow-md transform hover:rotate-2 transition-transform">B</div>
              <div className="bg-yellow-500 text-slate-950 font-black text-lg md:text-2xl flex items-center justify-center rounded-xl py-2 md:py-3 shadow-md transform -rotate-1 transition-transform">I</div>
              <div className="bg-green-600 text-white font-black text-lg md:text-2xl flex items-center justify-center rounded-xl py-2 md:py-3 shadow-md transform rotate-1 transition-transform">N</div>
              <div className="bg-blue-600 text-white font-black text-lg md:text-2xl flex items-center justify-center rounded-xl py-2 md:py-3 shadow-md transform -rotate-2 transition-transform">G</div>
              <div className="bg-purple-600 text-white font-black text-lg md:text-2xl flex items-center justify-center rounded-xl py-2 md:py-3 shadow-md transform rotate-2 transition-transform">O</div>
              
              {/* 25 Slots Cells mapping */}
              {card.map((cell, index) => {
                const isDrawn = cell.value !== 'FREE SPACE' && typeof cell.value === 'number' && drawnNumbers.includes(cell.value);
                const isFree = cell.value === 'FREE SPACE';

                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() => handleCellClick(index)}
                    className={`aspect-square relative flex flex-col items-center justify-center rounded-xl font-bold transition-all text-lg md:text-2xl border-2 cursor-pointer outline-none select-none
                      ${isFree 
                        ? 'bg-slate-800/80 border-yellow-500/40 text-yellow-500 font-black text-[9px] md:text-xs leading-none p-1 text-center scale-[1.02] shadow-[0_0_12px_rgba(234,179,8,0.1)]' 
                        : cell.daubed
                          ? 'bg-green-500/20 border-green-500 text-green-400 font-extrabold hover:bg-green-500/30 shadow-[0_0_15px_rgba(34,197,94,0.15)] animate-pulse'
                          : isDrawn
                            ? 'bg-amber-500/10 border-amber-500/50 text-amber-300 hover:bg-amber-500/20 bounce'
                            : 'bg-slate-800/65 border-slate-700/60 text-slate-200 hover:bg-slate-700 hover:border-slate-600'
                      }`}
                  >
                    {isFree ? (
                      <div className="flex flex-col items-center gap-1">
                        <span>FREESPACE</span>
                        <span className="text-[8px] tracking-wider text-slate-400 font-bold">ነፃ ቦታ</span>
                      </div>
                    ) : (
                      <span>{cell.value}</span>
                    )}

                    {/* Small letter label flag */}
                    {!isFree && (
                      <span className="absolute bottom-1 right-1.5 text-[8px] md:text-[9px] opacity-25 font-black text-slate-400">
                        {cell.column}
                      </span>
                    )}

                    {/* Checkmark indicator for marked fields */}
                    {cell.daubed && !isFree && (
                      <span className="absolute top-1 left-1.5 flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Action bottom section */}
          <div className="mt-4 md:mt-6 bg-slate-950 p-4 rounded-2xl border border-slate-800/80 flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="flex items-center gap-4 w-full sm:w-auto">
              <div className="w-10 h-10 bg-slate-900 border border-slate-800 rounded-xl flex items-center justify-center">
                <Coins className="w-5 h-5 text-yellow-500 animate-spin" style={{ animationDuration: '6s' }} />
              </div>
              <div>
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest block">የአሸናፊው ጃክፖት</span>
                <span className="text-xl md:text-2xl font-black text-yellow-500 tracking-tighter">
                  {jackpot.toLocaleString()} <span className="text-sm font-sans font-bold">ETB</span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end flex-wrap">
              {cardOwner === 'እርስዎ (Me)' ? (
                <button
                  type="button"
                  className="px-4 py-2.5 bg-green-500/10 border border-green-500/30 text-green-400 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-default"
                >
                  <Check className="w-3.5 h-3.5" />
                  የእርስዎ ካርቴላ ነው ✅
                </button>
              ) : cardOwner === null ? (
                <button
                  type="button"
                  onClick={handleBuyNewTicket}
                  className="px-4 py-2.5 bg-yellow-500 text-slate-950 hover:bg-yellow-400 rounded-xl text-xs font-black transition-all flex items-center gap-2 border border-yellow-500 hover:scale-[1.02] cursor-pointer shadow-lg shadow-yellow-500/20"
                  title="ይህንን ካርቴላ በ 10 ETB ይግዙ"
                >
                  <Coins className="w-3.5 h-3.5 stroke-[2.5px]" />
                  ይህን ካርቴላ ግዛ (10 ብር)
                </button>
              ) : (
                <button
                  type="button"
                  className="px-4 py-2.5 bg-slate-800/60 border border-slate-800 text-slate-500 rounded-xl text-xs font-black transition-all flex items-center gap-2 cursor-not-allowed"
                >
                  <span>🔒</span> በ{cardOwner} ተገዝቷል
                </button>
              )}

              <button 
                type="button"
                onClick={handleVerifyBingo}
                className="w-full sm:w-auto px-8 py-3 bg-red-600 hover:bg-red-500 active:scale-95 text-white font-black rounded-xl uppercase tracking-widest shadow-lg shadow-red-900/40 hover:shadow-red-500/20 transition-all text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Award className="w-4 h-4 animate-bounce" />
                ቢንጎ! (BINGO!)
              </button>
            </div>
          </div>

        </section>

        {/* Right Bento Column Grid Section (Col span 5, layouts split) */}
        <aside className="col-span-1 md:col-span-5 flex flex-col gap-4">
          
          {/* Ball Caller (Row 2 equivalent) */}
          <section className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 rounded-3xl border border-slate-800 p-5 flex flex-col shadow-xl">
            <div className="flex justify-between items-center mb-3">
              <span className="text-[11px] text-slate-400 font-black uppercase tracking-widest flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-yellow-500 animate-ping" />
                የአሁኑ የዕጣ ቁጥር
              </span>
              
              {/* Call speed control indicator */}
              <div className="flex items-center gap-2 bg-slate-950 px-2 py-0.5 rounded-lg border border-slate-800">
                <span className="text-[9px] text-slate-500 font-bold">ፍጥነት:</span>
                <select 
                  value={callSpeed} 
                  onChange={(e) => setCallSpeed(Number(e.target.value))}
                  className="bg-transparent text-[10px] font-bold text-yellow-500 outline-none cursor-pointer border-none"
                >
                  <option value="6" className="bg-slate-900 text-slate-200">ቀስ ያለ (6s)</option>
                  <option value="4" className="bg-slate-900 text-slate-200">መደበኛ (4s)</option>
                  <option value="2.5" className="bg-slate-900 text-slate-200">ፈጣን (2.5s)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-row items-center justify-center gap-6 py-3">
              {/* Giant Bingo Ball Display */}
              <div className="relative group">
                {/* Ball Ring Glow */}
                <div className="absolute inset-0 bg-white/10 rounded-full blur-xl group-hover:blur-2xl transition-all" />
                
                <div className="w-28 h-28 bg-gradient-to-tr from-slate-100 via-white to-slate-200 rounded-full flex flex-col items-center justify-center shadow-[0_0_35px_rgba(255,255,255,0.15)] border-8 border-slate-300 relative transform group-hover:scale-105 transition-transform">
                  {currentBall ? (
                    <>
                      <span className="text-slate-500 text-sm font-black leading-none tracking-widest">{currentBall.letter}</span>
                      <span className="text-slate-950 text-5xl font-black leading-none">{currentBall.number}</span>
                    </>
                  ) : (
                    <>
                      <span className="text-slate-400 text-xs font-black">ዝግጁ</span>
                      <span className="text-slate-500 text-lg font-black mt-1">ሀገርኛ</span>
                    </>
                  )}
                </div>
              </div>

              {/* Action Buttons to control calling */}
              <div className="flex flex-col gap-2 shrink-0">
                {lobbyCountdown !== null && (
                  <div className="w-32 bg-amber-500/15 border border-amber-500/30 text-amber-400 font-bold px-2 py-1.5 rounded-xl text-center text-[10px] animate-pulse flex flex-col items-center gap-0.5 shadow-sm">
                    <span className="text-[9px] uppercase tracking-wider text-amber-500/85">በራስ-ሰር ለመጀመር</span>
                    <span className="text-sm font-black font-mono">{lobbyCountdown}s</span>
                  </div>
                )}
                
                <button
                  type="button"
                  onClick={() => setIsPlaying(!isPlaying)}
                  className={`w-32 px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer
                    ${isPlaying 
                      ? 'bg-amber-600 hover:bg-amber-500 text-white' 
                      : 'bg-green-600 hover:bg-green-500 text-white'
                    }`}
                >
                  {isPlaying ? (
                    <>
                      <Pause className="w-3.5 h-3.5 fill-current" />
                      ቆም አድርግ
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      ጀምር (Auto)
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleResetGame}
                  className="w-32 px-4 py-2 bg-transparent hover:bg-red-500/10 text-slate-500 hover:text-red-400 rounded-xl text-[10px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3 h-3" />
                  ዳግም ጀምር
                </button>
              </div>
            </div>

            {/* Total called count bar */}
            <div className="mt-2 text-center text-[10px] font-bold text-slate-500">
              በዚሁ ዙር የወጡ ኳሶች ብዛት: <span className="text-slate-300">{drawnNumbers.length} / 75</span>
            </div>
          </section>

          {/* --- FINANCES AND HISTORY LEDGER BOARD (BENTO BLOCK) --- */}
          <section className="bg-slate-900 border border-slate-800 rounded-3xl p-5 flex flex-col shadow-xl">
            {/* Header Tabs */}
            <div className="flex justify-between items-center mb-4 border-b border-slate-850 pb-3">
              <div className="flex flex-wrap gap-2 w-full">
                <button
                  type="button"
                  onClick={() => setActiveHistoryTab('cartelas')}
                  className={`text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer flex-1 min-w-[100px] justify-center
                    ${activeHistoryTab === 'cartelas' 
                      ? 'bg-yellow-500 text-slate-950 shadow-md shadow-yellow-500/20' 
                      : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800/80'}`}
                >
                  <Sparkles className="w-3 h-3 text-cyan-400 stroke-[2.5px]" />
                  ካርቴላ መደብር (Store)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveHistoryTab('wallet')}
                  className={`text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer flex-1 min-w-[100px] justify-center
                    ${activeHistoryTab === 'wallet' 
                      ? 'bg-yellow-500 text-slate-950 shadow-md shadow-yellow-500/20' 
                      : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800/80'}`}
                >
                  <Wallet className="w-3 h-3 stroke-[2.5px]" />
                  የገንዘብ ስርዓት (Wallet)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveHistoryTab('balls')}
                  className={`text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer flex-1 min-w-[100px] justify-center
                    ${activeHistoryTab === 'balls' 
                      ? 'bg-yellow-500 text-slate-950 shadow-md shadow-yellow-500/20' 
                      : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800/80'}`}
                >
                  <History className="w-3 h-3 stroke-[2.5px]" />
                  የወጡ ቁጥሮች ({drawnNumbers.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveHistoryTab('admin');
                    if (isAdminVerified) {
                      fetchPendingClaims();
                    }
                  }}
                  className={`text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-xl transition-all flex items-center gap-1.5 cursor-pointer flex-1 min-w-[100px] justify-center
                    ${activeHistoryTab === 'admin' 
                      ? 'bg-yellow-500 text-slate-950 shadow-md shadow-yellow-500/20' 
                      : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800/80'}`}
                >
                  <Lock className="w-3 h-3 text-red-400 stroke-[2.5px]" />
                  አዘጋጅ (Admin)
                </button>
              </div>
            </div>

            {activeHistoryTab === 'cartelas' && (
              <div className="space-y-3 animate-in fade-in duration-200 flex flex-col flex-grow">
                <div className="flex justify-between items-center bg-slate-950/50 p-2.5 rounded-xl border border-slate-850">
                  <div>
                    <span className="text-[10px] text-yellow-500 font-extrabold tracking-widest uppercase block">🎲 የካርቴላዎች መደብር (Marketplace)</span>
                    <span className="text-[9px] text-slate-400 font-medium block mt-0.5">የእያንዳንዱን ካርቴላ ቁጥር ለማየትና ለመምረጥ ጠቅ ያድርጉ።</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetGame}
                    className="bg-slate-800 hover:bg-slate-700 hover:text-slate-100 text-[9px] font-black text-slate-300 px-2.5 py-1.5 rounded-lg border border-slate-700 flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                    title="አዲስ የካርቴላዎች ዝርዝር ያውርዱ"
                  >
                    <RotateCcw className="w-2.5 h-2.5 text-cyan-400" />
                    አዲስ ዙር
                  </button>
                </div>

                <div className="space-y-1.5 max-h-[178px] overflow-y-auto pr-1">
                  {cartelas.map((c) => {
                    const isSelected = c.id === cardId;
                    const isMine = c.owner === 'እርስዎ (Me)';
                    const isAvailable = c.owner === null;

                    return (
                      <div
                        key={c.id}
                        onClick={() => handleSelectCartela(c)}
                        className={`p-2.5 rounded-xl border transition-all flex justify-between items-center cursor-pointer relative group
                          ${isSelected 
                            ? 'bg-slate-950/90 border-yellow-500' 
                            : 'bg-slate-950/40 hover:bg-slate-900/60 border-slate-850'
                          }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0
                            ${isMine 
                              ? 'bg-green-500/10 text-green-400' 
                              : isAvailable 
                                ? 'bg-yellow-500/10 text-yellow-500 animate-pulse' 
                                : 'bg-slate-800/60 text-slate-500'}`}
                          >
                            {isMine ? '🥇' : isAvailable ? '🎫' : '🔒'}
                          </span>
                          
                          <div className="leading-tight">
                            <h4 className="text-[11px] font-black text-slate-200 flex items-center gap-1">
                              ካርቴላ #{c.id}
                              {isSelected && (
                                <span className="text-[7.5px] bg-yellow-500 text-slate-950 px-1 py-0.2 rounded font-black uppercase">
                                  እያዩበት ነው
                                </span>
                              )}
                            </h4>
                            <p className="text-[8.5px] text-slate-500 mt-0.5">
                              {isMine && <span className="text-green-400 font-bold">የእርስዎ የተመደበ ቋሚ ካርቴላ ✅</span>}
                              {isAvailable && <span className="text-yellow-500 font-bold">ያልተሸጠ • {c.price} ETB (ለመጫወት ይግዙ)</span>}
                              {!isMine && !isAvailable && (
                                <span className="text-slate-400 font-medium">የተሸጠላቸው: {c.owner} 👥</span>
                              )}
                            </p>
                          </div>
                        </div>

                        {/* Action status layout */}
                        <div className="shrink-0 font-sans" onClick={(e) => e.stopPropagation()}>
                          {isMine ? (
                            <span className="text-[8.5px] font-black text-green-400 bg-green-500/15 border border-green-500/30 px-2 py-1 rounded-md">
                              የኔ
                            </span>
                          ) : isAvailable ? (
                            <button
                              type="button"
                              onClick={() => {
                                handleSelectCartela(c);
                                handleBuyNewTicket();
                              }}
                              className="text-[8px] font-black text-slate-950 bg-yellow-500 hover:bg-yellow-400 px-2.5 py-1 rounded-md transition-all active:scale-95 cursor-pointer shadow-md shadow-yellow-500/10"
                            >
                              ግዛ ({c.price} ETB)
                            </button>
                          ) : (
                            <span className="text-[8px] font-black text-slate-500 bg-slate-900 px-2 py-1 rounded-md border border-slate-850">
                              ተሽጧል
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeHistoryTab === 'wallet' && (
              <div className="space-y-4 animate-in fade-in duration-200 flex flex-col flex-grow">
                {/* Balance Banner */}
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="text-[9px] text-slate-500 font-black tracking-widest uppercase block">የኪስ ቦርሳ ቀሪ ሂሳብ</span>
                    <h2 className="text-2xl font-mono font-black text-green-400 tracking-tight">
                      {balance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="text-xs font-sans text-slate-300 font-bold">ETB</span>
                    </h2>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0 animate-in fade-in duration-200">
                    <button
                      type="button"
                      onClick={() => setShowDepositModal(true)}
                      className="px-3 py-1.5 bg-green-500/10 hover:bg-green-500/25 text-green-400 rounded-xl text-[10px] font-black border border-green-500/30 flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3 stroke-[3px]" />
                      ገንዘብ አስገባ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowWithdrawModal(true);
                        setWithdrawSuccessMsg(null);
                        setWithdrawError(null);
                      }}
                      className="px-3 py-1.5 bg-amber-500/15 hover:bg-amber-500/25 text-yellow-500 rounded-xl text-[10px] font-black border border-yellow-500/25 flex items-center justify-center gap-1 cursor-pointer transition-colors"
                    >
                      <ArrowUpRight className="w-3 h-3 stroke-[3px]" />
                      ገንዘብ አውጣ
                    </button>
                  </div>
                </div>

                {/* Ledger list */}
                <div className="flex flex-col flex-grow min-h-[120px]">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-[10px] text-slate-500 font-black tracking-wider uppercase">የግብይት ታሪክ (Ledger)</span>
                    <span className="text-[9px] text-slate-600 font-extrabold font-mono font-bold">ETB</span>
                  </div>

                  {transactions.length === 0 ? (
                    <div className="flex-grow flex items-center justify-center border border-dashed border-slate-800 rounded-2xl p-4 min-h-[100px]">
                      <span className="text-[11px] text-slate-500 font-bold">ምንም አይነት የገንዘብ ዝውውር አልተመዘገበም።</span>
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-1">
                      {transactions.map((tx) => {
                        const isNeg = tx.amount < 0;
                        return (
                          <div 
                            key={tx.id}
                            className="bg-slate-950/60 hover:bg-slate-950/90 p-2.5 rounded-xl border border-slate-850 flex justify-between items-center transition-colors text-xs"
                          >
                            <div className="flex items-center gap-2">
                              <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0
                                ${tx.type === 'deposit' 
                                  ? 'bg-green-500/10 text-green-400' 
                                  : tx.type === 'win'
                                    ? 'bg-yellow-500/10 text-yellow-400'
                                    : 'bg-red-500/10 text-red-400'}`}
                              >
                                {tx.type === 'deposit' && '📲'}
                                {tx.type === 'withdrawal' && '🏦'}
                                {tx.type === 'purchase' && '🎰'}
                                {tx.type === 'win' && '🏆'}
                              </span>
                              <div className="leading-tight">
                                <p className="font-bold text-slate-200 text-[11px]">
                                  {tx.type === 'deposit' && `ገቢ የተደረገ (${tx.method === 'gift' ? 'ነጻ ስጦታ' : tx.method})`}
                                  {tx.type === 'withdrawal' && `የወጣ ብር (${tx.method})`}
                                  {tx.type === 'purchase' && 'የካርድ መግዣ (ትኬት)'}
                                  {tx.type === 'win' && 'ቢንጎ ጃክፖት ሽልማት'}
                                </p>
                                <span className="text-[8px] text-slate-500 font-extrabold block">
                                  {tx.timestamp} • {tx.status === 'completed' ? 'ተጠናቋል' : 'በሂደት ላይ'}
                                </span>
                              </div>
                            </div>
                            <span className={`font-mono text-[11px] font-extrabold ${isNeg ? 'text-red-400' : 'text-green-400'}`}>
                              {isNeg ? '-' : '+'}{Math.abs(tx.amount).toLocaleString(undefined, { minimumFractionDigits: 1 })}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeHistoryTab === 'balls' && (
              <div className="animate-in fade-in duration-200 flex flex-col flex-grow">
                <div className="flex justify-between items-center mb-2.5">
                  <h3 className="text-[10px] text-slate-500 font-black uppercase tracking-wider">ለማረጋገጫ የቀረቡ ቁጥሮች</h3>
                  <span className="text-[9px] text-slate-600 font-extrabold font-mono font-bold">1 – 75 BINGO</span>
                </div>

                {drawnNumbers.length === 0 ? (
                  <div className="h-[180px] flex items-center justify-center border border-dashed border-slate-800 rounded-2xl p-4">
                    <p className="text-xs text-slate-500 font-bold text-center leading-relaxed">
                      ጨዋታውን ሲጀምሩ የወጡ ኳሶች እዚህ ይደረደራሉ። የገዙትን Bingo ካርድ ይመልከቱ!
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-6 sm:grid-cols-8 md:grid-cols-6 gap-2 max-h-[180px] overflow-y-auto pr-1">
                    {drawnNumbers.map((num, i) => {
                      const letter = getLetterForNumber(num);
                      const isLatest = i === drawnNumbers.length - 1;
                      return (
                        <div 
                          key={i}
                          className={`w-9 h-9 rounded-full flex flex-col items-center justify-center text-xs font-bold relative border shrink-0 mx-auto
                            ${isLatest 
                              ? 'bg-yellow-400 text-slate-950 border-yellow-300 font-black scale-105 shadow-[0_0_12px_rgba(234,179,8,0.355)] animate-pulse' 
                              : 'bg-slate-950 text-slate-300 border-slate-800'
                            }`}
                          title={`${letter}-${num}`}
                        >
                          <span className={`text-[8px] leading-none ${isLatest ? 'text-slate-700 font-black' : 'text-slate-500'}`}>{letter}</span>
                          <span className="leading-none text-xs font-bold">{num}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeHistoryTab === 'admin' && (
              <div className="animate-in fade-in duration-200 flex flex-col flex-grow space-y-4">
                
                {/* 1. Unauthorized State: Request PIN code */}
                {!isAdminVerified ? (
                  <form onSubmit={handleAdminLogin} className="bg-slate-950/70 border border-slate-850 p-5 rounded-2xl space-y-4 text-center">
                    <div className="mx-auto w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center border border-red-500/20">
                      <Lock className="w-5 h-5 text-red-500" />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-slate-200 uppercase tracking-widest">የአስተዳዳሪ ማረጋገጫ (Admin Lock)</h4>
                      <p className="text-[10px] text-slate-500 mt-1">የአዘጋጅ ቁጥጥር ፓነልን ለመክፈት የአድሚን ሚስጥር ፒን ቁጥር ያስገቡ</p>
                    </div>

                    <div className="space-y-1">
                      <input
                        type="password"
                        maxLength={4}
                        placeholder="••••"
                        value={adminPinInput}
                        onChange={(e) => setAdminPinInput(e.target.value)}
                        className="text-center w-24 tracking-[0.75em] font-mono font-black text-lg bg-slate-900 border border-slate-800 rounded-xl py-2 focus:outline-none focus:border-yellow-500 text-yellow-400"
                        required
                      />
                      <span className="block text-[8.5px] text-slate-600 font-extrabold uppercase">💡 ነባሪ የአድሚን ፒን ቁጥር: 1234</span>
                    </div>

                    {adminError && (
                      <div className="p-2.5 bg-red-950/30 border border-red-500/20 text-red-400 font-bold rounded-xl text-[10px]">
                        ⚠️ {adminError}
                      </div>
                    )}

                    <button
                      type="submit"
                      className="w-full bg-yellow-500 hover:bg-yellow-400 font-black text-slate-950 py-2.5 rounded-xl text-xs uppercase tracking-widest cursor-pointer active:scale-98 transition-all"
                    >
                      ማረጋገጫ ፈጽም
                    </button>
                  </form>
                ) : (
                  /* 2. Authorized State: Config & Claims Panel */
                  <div className="space-y-4">
                    
                    {/* Header Controls */}
                    <div className="flex justify-between items-center bg-slate-950 p-3 rounded-xl border border-slate-850">
                      <div>
                        <span className="text-[10px] text-yellow-500 font-black block">🔑 አስተዳዳሪ-01 (LIVE)</span>
                        <span className="text-[9px] text-[#00a2e8] font-bold block">የግብይቶች ማጽደቂያ ክፍል</span>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            fetchPendingClaims();
                            showTemporaryToast('የግብይት መዝገብ ታድሷል! 🔄');
                          }}
                          className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-lg text-[9px] font-extrabold text-slate-300 cursor-pointer"
                          disabled={adminLoading}
                        >
                          {adminLoading ? '...' : 'አድስ 🔄'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAdminVerified(false);
                            showTemporaryToast('ከአድሚን ወጥተዋል። 🔒');
                          }}
                          className="px-2.5 py-1 bg-red-950/20 hover:bg-red-950/40 border border-red-500/20 rounded-lg text-[9px] font-extrabold text-red-400 cursor-pointer"
                        >
                          ውጣ 🔒
                        </button>
                      </div>
                    </div>

                    {adminSuccessMsg && (
                      <div className="p-3 bg-green-950/40 border border-green-500/20 text-green-300 font-bold rounded-xl text-xs text-center">
                        {adminSuccessMsg}
                      </div>
                    )}

                    {adminError && (
                      <div className="p-3 bg-red-950/40 border border-red-500/20 text-red-300 font-bold rounded-xl text-xs text-center animate-pulse">
                        ⚠️ {adminError}
                      </div>
                    )}

                    {/* SECTION A: Pending player claims */}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center px-1">
                        <span className="text-[10px] text-slate-500 font-black uppercase">ለማረጋገጫ የቀረቡ መጠየቂያዎች ({pendingClaims.length})</span>
                        <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                      </div>

                      {adminLoading && pendingClaims.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500 font-bold">
                          ግብይቶችን በመጫን ላይ... 🔄
                        </div>
                      ) : pendingClaims.length === 0 ? (
                        <div className="bg-slate-950/30 border border-dashed border-slate-850 p-6 rounded-2xl text-center space-y-1.5">
                          <span className="text-xl block">✅</span>
                          <h5 className="text-[11px] font-black text-slate-400">ምንም ያልተመለሰ ጥያቄ የለም!</h5>
                          <p className="text-[9px] text-slate-600">ሁሉም የኢትዮጵያ ንግድ ባንክ (CBE) እና የቴሌብር ግብይቶች ተስተናግደዋል።</p>
                        </div>
                      ) : (
                        <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                          {pendingClaims.map((claim) => (
                            <div key={claim.tx_ref} className="bg-slate-950 border border-slate-850 p-3 rounded-2xl space-y-2 bg-gradient-to-br from-slate-950 to-slate-900 shadow">
                              <div className="flex justify-between items-start gap-1">
                                <span className={`text-[9px] font-black uppercase rounded px-2 py-0.5 ${claim.method === 'cbe' ? 'bg-green-500/10 text-green-500 border border-green-500/20' : 'bg-[#00a2e8]/10 text-sky-400 border border-[#00a2e8]/20'}`}>
                                  📌 {claim.method === 'cbe' ? 'የኢትዮጵያ ንግድ ባንክ (CBE)' : 'ቴሌብር (telebirr)'}
                                </span>
                                <span className="text-xs font-mono font-black text-yellow-400">
                                  {claim.amount} ETB
                                </span>
                              </div>

                              <div className="text-[10.5px] text-slate-400 font-bold space-y-1 py-1 border-y border-slate-900 border-dashed">
                                <div className="flex justify-between">
                                  <span className="text-slate-500">ላኪ ጠያቂ፡</span>
                                  <span className="text-slate-300 font-extrabold">{claim.senderName}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-500">ስልክ፡</span>
                                  <span className="text-slate-300 font-mono font-bold">{claim.senderPhone}</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-500">የደረሰኝ ቁጥር (Ref)፡</span>
                                  <div className="flex items-center gap-1.5 shrink ml-auto">
                                    <span className="font-mono text-cyan-400 font-extrabold text-[10px] break-all">{claim.transactionId}</span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(claim.transactionId);
                                        showTemporaryToast('FT ግብይት ቁጥር ኮፒ ተደርጓል! 📋');
                                      }}
                                      className="text-[9px] text-yellow-500 hover:text-yellow-400 hover:underline cursor-pointer font-bold"
                                    >
                                      ኮፒ
                                    </button>
                                  </div>
                                </div>
                              </div>

                              <div className="flex gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => handleApproveClaim(claim.tx_ref, claim.amount, claim.senderName)}
                                  className="flex-1 bg-green-500 hover:bg-green-400 text-slate-950 font-black text-[10px] py-1.5 rounded-xl text-center cursor-pointer transition-colors"
                                >
                                  ✔ ፍቀድ (Approve)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeclineClaim(claim.tx_ref, claim.amount, claim.senderName)}
                                  className="flex-1 border border-red-500/30 hover:bg-red-500/10 text-red-400 font-black text-[10px] py-1.5 rounded-xl text-center cursor-pointer transition-colors"
                                >
                                  ✖ ውድቅ (Decline)
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* SECTION B: Host recipient config customizer */}
                    <div className="bg-slate-950 p-3.5 rounded-2xl border border-slate-850 space-y-3">
                      <div className="flex items-center gap-1.5">
                        <Settings className="w-3.5 h-3.5 text-yellow-500" />
                        <h4 className="text-[10px] text-slate-300 font-black uppercase tracking-widest">የባንክ መለያዎች መመሪያ ማሻሻያ</h4>
                      </div>

                      <form onSubmit={handleSaveHostConfig} className="space-y-2.5">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[8.5px] font-black text-slate-500 uppercase block mb-1">CBE የሂሳብ ስም</label>
                            <input
                              type="text"
                              value={hostAccountName}
                              onChange={(e) => setHostAccountName(e.target.value)}
                              placeholder="ለምሳሌ፡ ዮሴፍ በቀለ"
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-300 focus:outline-none focus:border-yellow-500 font-semibold"
                              required
                            />
                          </div>
                          <div>
                            <label className="text-[8.5px] font-black text-slate-500 uppercase block mb-1">CBE የሂሳብ ቁጥር (Acc No)</label>
                            <input
                              type="text"
                              value={hostAccountNo}
                              onChange={(e) => setHostAccountNo(e.target.value)}
                              placeholder="CBE የሂሳብ ቁጥር"
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-300 focus:outline-none focus:border-yellow-500 font-mono font-bold"
                              required
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[8.5px] font-black text-slate-500 uppercase block mb-1">Telebirr ስልክ ቁጥር</label>
                            <input
                              type="text"
                              value={hostTelebirrPhone}
                              onChange={(e) => setHostTelebirrPhone(e.target.value)}
                              placeholder="የቴሌብር ስልክ"
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-300 focus:outline-none focus:border-yellow-500 font-mono font-bold"
                              required
                            />
                          </div>
                          <div>
                            <label className="text-[8.5px] font-black text-slate-500 uppercase block mb-1">የሲቢኢ ብር (CBE Birr) ቁጥር</label>
                            <input
                              type="text"
                              value={hostCbeBirrNo}
                              onChange={(e) => setHostCbeBirrNo(e.target.value)}
                              placeholder="የሲቢኢ ብር ቁጥር"
                              className="w-full bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-300 focus:outline-none focus:border-yellow-500 font-mono font-bold"
                              required
                            />
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={adminLoading}
                          className="w-full bg-gradient-to-r from-yellow-500 to-amber-500 hover:from-yellow-400 hover:to-amber-400 text-slate-950 font-black py-2 rounded-xl text-[10px] uppercase tracking-wider cursor-pointer"
                        >
                          {adminLoading ? 'መረጃ በመቀየር ላይ...' : 'የባንክ መረጃዎችን ዝጋ/አሻሽል (Save Config)'}
                        </button>
                      </form>
                    </div>

                  </div>
                )}

              </div>
            )}
          </section>

          {/* Simulated Active Chat feed */}
          <section className="bg-slate-900 rounded-3xl border border-slate-800 p-4 flex flex-col shadow-lg h-[260px]">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-xs font-black uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-ping" />
                የተሳታፊዎች ውይይት
              </h3>
              <span className="text-[9px] bg-green-500/10 text-green-400 px-2.5 py-0.5 rounded-full font-extrabold uppercase">
                482 በመስመር ላይ
              </span>
            </div>

            {/* Message streams */}
            <div className="flex-grow overflow-y-auto space-y-2 pr-1 text-xs mb-3 flex flex-col">
              {chatMessages.map((msg) => (
                <div 
                  key={msg.id} 
                  className={`flex items-start gap-2 max-w-[85%] ${msg.isMe ? 'ml-auto flex-row-reverse' : ''}`}
                >
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] text-white font-black shrink-0 ${SHIELDS[Math.floor(msg.sender.charCodeAt(0) % SHIELDS.length)]}`}>
                    {msg.sender.substring(0, 1)}
                  </div>
                  
                  <div className={`p-2.5 rounded-xl text-[11px] ${msg.isMe ? 'bg-yellow-500 text-slate-950 rounded-tr-none' : 'bg-slate-800 text-slate-200 rounded-tl-none'}`}>
                    <p className={`text-[10px] font-black opacity-80 mb-0.5 ${msg.isMe ? 'text-slate-900' : msg.color}`}>
                      {msg.sender}
                    </p>
                    <p className="leading-snug break-words font-semibold">{msg.message}</p>
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            {/* Chat message input and reactions removed as requested */}
          </section>

        </aside>
      </main>

      {/* Footer statistics and compliance rules bar */}
      <footer className="mt-8 flex flex-col sm:flex-row items-center justify-between text-slate-600 border-t border-slate-900 pt-5 text-sm gap-4">
        <div className="flex flex-wrap gap-4 md:gap-6 text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
          <a href="#rules" onClick={(e) => { e.preventDefault(); setShowHowToPlay(true); }} className="hover:text-yellow-500 transition-colors">የአጠቃቀም ደንቦች (Rules)</a>
          <span>•</span>
          <span className="text-slate-600">ደህንነቱ የተጠበቀ መድረክ (Secure Sandbox)</span>
        </div>
        <div className="flex items-center gap-2 bg-slate-900/50 py-1.5 px-3 rounded-full border border-slate-800/50">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
          <span className="text-[10px] font-black tracking-wider uppercase text-slate-400">ሰርቨር አስተማማኝ ነው (Stable)</span>
        </div>
      </footer>

      {/* --- MODAL 1: DEPOSIT FUNDING POPUP --- */}
      {showDepositModal && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative max-h-[90vh] overflow-y-auto animate-in fade-in zoom-in duration-155">
            
            <button 
              type="button"
              onClick={() => { 
                setShowDepositModal(false); 
                setDepositSuccessMsg(null); 
                setDepositError(null);
                setPaymentCheckoutUrl(null);
                setPendingTxRef(null);
              }}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-100 font-bold text-lg cursor-pointer transition-colors"
            >
              ✕
            </button>

            <h3 className="text-xl font-black mb-1 flex items-center gap-2 text-slate-100">
              <Plus className="text-yellow-500 w-5 h-5 stroke-[2.5px]" />
              ቀሪ ሂሳብ ማስገቢያ (Deposit)
            </h3>
            <p className="text-xs text-slate-400 mb-4 font-bold uppercase tracking-wider">
              ብር ያስገቡ • ሒሳብዎን ይሙሉና ይጫወቱ
            </p>

            {/* Direct P2P bank transfer form (No Chapa account required) */}
            <form onSubmit={handleProcessP2pDeposit} className="space-y-4">
              {/* Destination Details Display Card */}
              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-850 space-y-2.5 relative overflow-hidden">
                <div className="absolute top-0 right-0 left-0 h-[2px] bg-yellow-500" />
                <span className="text-[10px] text-yellow-500 font-black tracking-wider uppercase block">📋 የአስተዳዳሪው የክፍያ ዝርዝር (ወደዚህ ያስተላልፉ)</span>
                
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between items-center py-1">
                    <span className="text-slate-500 font-bold">የባንክ ስም፡</span>
                    <span className="text-slate-300 font-bold">የኢትዮጵያ ንግድ ባንክ (CBE)</span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-t border-slate-900">
                    <span className="text-slate-500 font-bold">የሂሳብ ተቀባይ ስም፡</span>
                    <span className="text-slate-300 font-extrabold text-right">{hostAccountName}</span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-t border-slate-900 gap-2">
                    <span className="text-slate-500 font-bold shrink-0">የሂሳብ ቁጥር (Acc No)፡</span>
                    <div className="flex items-center gap-1.5 bg-slate-900 py-0.5 px-2 rounded border border-slate-800 shrink ml-auto">
                      <span className="font-mono text-green-400 font-extrabold tracking-tight text-xs break-all">{hostAccountNo}</span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(hostAccountNo);
                          showTemporaryToast('የባንክ ሂሳብ ቁጥሩ ኮፒ ተደርጓል! 📋');
                        }}
                        className="text-[10.5px] text-yellow-500 hover:text-yellow-400 font-bold cursor-pointer"
                      >
                        ኮፒ
                      </button>
                    </div>
                  </div>
                </div>

                <div className="text-[10px] text-slate-400 leading-relaxed pt-1.5 border-t border-slate-900">
                  💡 <span className="font-bold text-slate-300">መመሪያ:</span> እባክዎ በባንክ መተግበሪያዎ (CBE Mobile/CBE Birr) በመጠቀም ከላይ ወዳለው ሂሳብ ባንክ ማስተላለፍ ያድርጉ። ከዚያ ዝርዝሩን ከታች ይሙሉ።
                </div>
              </div>

              {/* Amount selection and manual input */}
              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">
                  1. የተላለፈው የብር መጠን (ETB)
                </label>
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {['100', '250', '550', '1000'].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setDepositAmount(val)}
                      className="py-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-xs font-mono font-bold cursor-pointer text-slate-300 transition-colors"
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  placeholder="የብር መጠን ያስገቡ..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-500 text-slate-200 font-mono font-bold"
                  required
                />
              </div>

              {/* Reference ID input */}
              <div className="space-y-1.5">
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest">
                  2. የግብይት መለያ ቁጥር (Transaction Ref / FT...)
                </label>
                <input
                  type="text"
                  value={p2pTxId}
                  onChange={(e) => setP2pTxId(e.target.value)}
                  placeholder="ለምሳሌ፡ FT2615923058 / S... (ከደረሰኙ መለያ ቁጥር)"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-500 text-slate-200 font-mono font-bold"
                  required
                />
              </div>

              {/* Player details */}
              <div className="bg-slate-950/40 border border-slate-850 p-3 rounded-2xl space-y-2.5">
                <span className="text-[9px] text-slate-500 font-black tracking-wider uppercase block">👤 ተቀባዩ እንዲያረጋግጠው የእርሶ መረጃ</span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <input
                      type="text"
                      value={p2pSenderName}
                      onChange={(e) => setP2pSenderName(e.target.value)}
                      placeholder="የእርሶ ስም (ስም)"
                      className="w-full bg-slate-950 border border-slate-850 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-yellow-500 text-slate-300 font-bold"
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      value={p2pSenderPhone}
                      onChange={(e) => setP2pSenderPhone(e.target.value)}
                      placeholder="ያስገቡበት ስልክ ቁጥር"
                      className="w-full bg-slate-950 border border-slate-850 rounded-lg px-2.5 py-1.5 text-xs focus:outline-none focus:border-yellow-500 text-slate-300 font-mono font-bold"
                    />
                  </div>
                </div>
              </div>

              {depositError && (
                <div className="p-3 bg-red-950/40 border border-red-500/30 text-red-300 rounded-xl text-xs text-center font-bold">
                  ⚠️ {depositError}
                </div>
              )}

              {depositSuccessMsg && (
                <div className="p-3 bg-green-950/30 border border-green-500/30 text-green-300 rounded-xl text-xs text-center font-bold leading-relaxed">
                  {depositSuccessMsg}
                </div>
              )}

              {/* P2P Action status triggers */}
              {pendingTxRef ? (
                <div className="bg-slate-950/70 p-3 rounded-xl border border-slate-850 flex items-center justify-center gap-2 text-[11px] text-yellow-500 font-bold">
                  <span className="w-2.5 h-2.5 bg-yellow-500 rounded-full animate-ping shrink-0" />
                  <span>የተላለፈበትን ሁኔታ በአስተዳዳሪው እንዲጸድቅ በመጠባበቅ ላይ...</span>
                </div>
              ) : (
                <button
                  type="submit"
                  disabled={depositLoading}
                  className="w-full bg-yellow-500 hover:bg-yellow-400 disabled:opacity-40 text-slate-950 font-black py-3 rounded-xl transition-all shadow-lg shadow-yellow-500/10 text-xs tracking-wider uppercase cursor-pointer flex items-center justify-center gap-1.5"
                >
                  {depositLoading ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-slate-950 border-t-transparent rounded-full animate-spin" />
                      ማረጋገጫ በመላክ ላይ...
                    </>
                  ) : (
                    'የክፍያ ማረጋገጫ ረቂቅ አስገባ (Submit)'
                  )}
                </button>
              )}

            </form>



          </div>
        </div>
      )}

      {/* --- MODAL: WITHDRAW FUNDING POPUP --- */}
      {showWithdrawModal && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-md p-6 shadow-2xl relative animate-in fade-in zoom-in duration-150">
            
            <button 
              type="button"
              onClick={() => { setShowWithdrawModal(false); setWithdrawSuccessMsg(null); setWithdrawError(null); }}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-100 font-bold text-lg cursor-pointer text-slate-400"
            >
              ✕
            </button>

            <h3 className="text-xl font-black mb-1 flex items-center gap-2">
              <ArrowUpRight className="text-yellow-500 w-5 h-5 stroke-[2.5px]" />
              ብር ማውጫ (Withdraw)
            </h3>
            <p className="text-xs text-slate-400 mb-4 font-bold uppercase tracking-wider">
              ያሸነፉትን የቢንጎ የገንዘብ ሽልማት በቀጥታ ወደ ንግድ ባንክ (CBE) አካውንትዎ ያስተላልፉ።
            </p>

            <form onSubmit={handleProcessWithdraw} className="space-y-4">

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5">
                  የንግድ ባንክ (CBE) ሂሳብ ቁጥር
                </label>
                <input
                  type="text"
                  value={withdrawPhone}
                  onChange={(e) => setWithdrawPhone(e.target.value)}
                  placeholder="ለምሳሌ፡ 1000123456789..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-500 text-slate-200 font-mono font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-400 uppercase tracking-widest mb-1.5 flex justify-between">
                  <span>የማውጫ መጠን (ETB)</span>
                  <span className="text-slate-500">ያሉዎት፡ {balance.toLocaleString()} ETB</span>
                </label>
                <div className="grid grid-cols-4 gap-2 mb-2">
                  {['100', '250', '500', '1000'].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setWithdrawAmount(val)}
                      className="py-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-xs font-mono font-bold cursor-pointer text-slate-300"
                    >
                      {val}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="የብር መጠን ያስገቡ..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-yellow-500 text-slate-200 font-mono font-bold"
                  required
                />
              </div>

              {withdrawError && (
                <div className="p-3 bg-red-950/40 border border-red-500 text-red-300 rounded-xl text-xs text-center font-bold animate-pulse">
                  ⚠️ {withdrawError}
                </div>
              )}

              {withdrawSuccessMsg ? (
                <div className="p-3 bg-green-950/40 border border-green-500 text-green-300 rounded-xl text-xs text-center font-bold">
                  {withdrawSuccessMsg}
                </div>
              ) : (
                <button
                  type="submit"
                  className="w-full bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-black py-3 rounded-xl transition-all shadow-lg shadow-yellow-500/20 text-xs tracking-wider uppercase cursor-pointer"
                >
                  የብር ማውጣት ሂደትን ጀምር
                </button>
              )}

            </form>

          </div>
        </div>
      )}

      {/* --- MODAL 2: HOW TO PLAY --- */}
      {showHowToPlay && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-lg p-6 shadow-2xl relative animate-in fade-in zoom-in duration-150">
            
            <button 
              type="button"
              onClick={() => setShowHowToPlay(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-100 font-bold text-lg cursor-pointer"
            >
              ✕
            </button>

            <h3 className="text-xl font-black mb-3 flex items-center gap-2">
              <HelpCircle className="text-yellow-400 w-5 h-5" />
              እንዴት ይጫወታል? (How to Play)
            </h3>

            <div className="space-y-3.5 text-xs text-slate-300 leading-relaxed overflow-y-auto max-h-[350px] pr-2">
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <h4 className="font-black text-yellow-500 mb-1">1. ጨዋታው ምንድን ነው?</h4>
                <p>ሀበሻ ቢንጎ በ 1 እና በ 75 መካከል ያሉ ቁጥሮችን በዘፈቀደ የሚጠራ ሀገርኛ መድረክ ነው። ግብዎ በካርድዎ ላይ ያሉትን ቁጥሮች ከተጠሩት ጋር ማዛመድ ነው።</p>
              </div>

              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <h4 className="font-black text-yellow-500 mb-1">2. ካርድ እና አውቶ-ዳውብ (Auto-Daub)</h4>
                <p>አዲስ ካርድ በ10 ETB መግዛት ይቻላል። <strong>አውቶ-ዳውብ</strong> ከበራ ሲስተሙ የወጡትን ቁጥሮች በካርድዎ ላይ በራሱ ምልክት ያደርጋል። ካጠፉት ግን የወጡትን ቁጥሮች በራስዎ ጠቅ በማድረግ ምልክት ማድረግ አለብዎት።</p>
              </div>

              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800">
                <h4 className="font-black text-yellow-500 mb-1">3. ማሸነፍ እና ቢንጎ (BINGO)</h4>
                <p>በካርድዎ ላይ አግድም ፣ አቀባዊ ፣ ወይም ሰያፍ ባለ 5 መስመር ቁጥሮች ሲሞሉ ፣ ወይም የካርዱ 4 ማዕዘኖች ሲMARKED ሲደረጉ <strong>"BINGO!"</strong> የሚለውን ትልቅ ቀይ ቁልፍ በመጫን ጃክፖቱን መውሰድ ይችላሉ!</p>
              </div>

              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-center">
                <p className="font-black text-green-400">መልካም ዕድል ለሁላችሁም! 🇪🇹✨</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowHowToPlay(false)}
              className="mt-5 w-full bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-2.5 rounded-xl text-xs transition-all cursor-pointer"
            >
              ተረድቻለሁ
            </button>
          </div>
        </div>
      )}

      {/* --- MODAL 3: BINGO JACKPOT WINNER CELEBRATION! --- */}
      {winModal && (
        <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-gradient-to-tr from-yellow-600/30 via-slate-900 to-green-600/30 border-2 border-yellow-500 rounded-3xl w-full max-w-md p-8 shadow-2xl relative text-center animate-in fade-in zoom-in spin-in-1 duration-300">
            
            {/* Celebratory sparkles icon background overlay */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-10 pointer-events-none">
              <Sparkles className="w-56 h-56 text-yellow-500 animate-spin" style={{ animationDuration: '20s' }} />
            </div>

            <span className="text-6xl block mb-4 animate-bounce">🏆</span>
            
            <h2 className="text-3xl font-black text-yellow-500 tracking-tighter mb-1">
              🎉 ቢንጎ! (BINGO!) 🎉
            </h2>
            <p className="text-[11px] text-slate-400 uppercase tracking-widest font-bold mb-4">
              እንኳን ደስ አልዎት - የታላቁ ጃክፖት አሸናፊ!
            </p>

            <div className="bg-slate-950/80 p-5 rounded-2xl border border-yellow-500/30 mb-6 relative">
              <h4 className="text-xs text-slate-500 font-black tracking-widest uppercase mb-1">የተሸለመው የገንዘብ መጠን</h4>
              <p className="text-3xl font-mono font-black text-green-400">
                +{recentWinAmount.toLocaleString()} <span className="text-sm font-sans">ETB</span>
              </p>
            </div>

            <div className="space-y-2 mb-6">
              <p className="text-xs text-slate-300 font-semibold">
                አሸናፊው ካርድ ቁጥር: <strong className="text-white font-mono">#{cardId}</strong>
              </p>
              <p className="text-xs text-slate-400 italic">
                ተሸላሚው ሂሳብዎ ላይ ገቢ ተደርጓል። ሌላ ጨዋታ አሁን መጀመር ይችላሉ።
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setWinModal(false);
                handleBuyNewTicket();
              }}
              className="w-full bg-gradient-to-r from-red-600 via-yellow-500 to-green-600 hover:brightness-110 text-slate-950 font-black py-3.5 rounded-xl shadow-lg transition-all text-xs uppercase tracking-widest cursor-pointer"
            >
              አዲስ ትኬት ገዝተው ይቀጥሉ (10 ETB)
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
