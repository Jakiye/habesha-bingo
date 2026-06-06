import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Simple in-memory ledger store for transactions so we can verify payments offline/sandbox
interface LocalTx {
  amount: number;
  method: string;
  status: 'pending' | 'success' | 'failed';
  timestamp: number;
  transactionId?: string; // Player-entered receipt confirmation RT/FT number
  senderName?: string;
  senderPhone?: string;
}
const localTxStore = new Map<string, LocalTx>();

// Host / Admin bank configurations
interface HostConfig {
  accountName: string;
  accountNo: string;
  telebirrPhone: string;
  cbeBirrNo: string;
}

let hostConfig: HostConfig = {
  accountName: 'abay tamire kassa',
  accountNo: '1000608728612',
  telebirrPhone: '0976181803',
  cbeBirrNo: '0976181803'
};

const app = express();
app.use(express.json());

async function startServer() {
  // GET: Retrieve host banking details
  app.get('/api/host/cbe-config', (req, res) => {
    res.json(hostConfig);
  });

  // POST: Update host banking details (Admin Console)
  app.post('/api/host/cbe-config', (req, res) => {
    try {
      const { accountName, accountNo, telebirrPhone, cbeBirrNo } = req.body;
      if (accountName) hostConfig.accountName = accountName;
      if (accountNo) hostConfig.accountNo = accountNo;
      if (telebirrPhone) hostConfig.telebirrPhone = telebirrPhone;
      if (cbeBirrNo) hostConfig.cbeBirrNo = cbeBirrNo;
      
      console.log('[Host Config Updated]', hostConfig);
      res.json({ status: 'success', config: hostConfig });
    } catch (err: any) {
      res.status(500).json({ error: 'config_failed', message: err.message });
    }
  });

  // POST: Peer-to-Peer Bank Transfer Submission (No Chapa Account Required)
  app.post('/api/pay/p2p-submit', (req, res) => {
    try {
      const { amount, method, transactionId, senderName, senderPhone } = req.body;
      
      const amountVal = parseFloat(amount);
      if (isNaN(amountVal) || amountVal <= 0) {
        return res.status(400).json({ error: 'invalid_amount', message: 'እባክዎ የተላለፈውን ትክክለኛ የብር መጠን ያስገቡ!' });
      }

      if (!transactionId || transactionId.trim() === '') {
        return res.status(400).json({ error: 'missing_ref', message: 'የደረሰኝ መለያ ቁጥር (Transaction ID / Ref) ማስገባት ግዴታ ነው!' });
      }

      // Check if reference id already exists to prevent duplicate fraud claims
      for (const [_, tx] of localTxStore.entries()) {
        if (tx.transactionId === transactionId.trim()) {
          return res.status(400).json({ 
            error: 'duplicate_ref', 
            message: 'ይህ የደረሰኝ መለያ ቁጥር ቀደም ብሎ ቀርቧል። እባክዎ ትክክለኛ ማረጋገጫ ያስገቡ።' 
          });
        }
      }

      const txRef = `tx-p2p-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

      // Save as pending status for moderator approval
      localTxStore.set(txRef, {
        amount: amountVal,
        method: method || 'cbe',
        status: 'pending',
        timestamp: Date.now(),
        transactionId: transactionId.trim(),
        senderName: senderName || 'ያልታወቀ ተጫዋች',
        senderPhone: senderPhone || 'ስልክ አልተገለጸም'
      });

      console.log(`[P2P Claim Submitted] Ref: ${txRef}, Amt: ${amountVal}, ID: ${transactionId}`);

      res.json({
        status: 'success',
        tx_ref: txRef,
        message: 'ማረጋገጫዎ በተሳካ ሁኔታ ቀርቧል። እባክዎን አስተዳዳሪው እስኪያረጋግጥ ይጠብቁ።'
      });
    } catch (err: any) {
      res.status(500).json({ error: 'submission_error', message: err.message });
    }
  });

  // GET: Fetch all pending peer-to-peer claims for admin review
  app.get('/api/pay/p2p-pending', (req, res) => {
    const list: any[] = [];
    localTxStore.forEach((tx, ref) => {
      if (tx.status === 'pending' && tx.transactionId) {
        list.push({
          tx_ref: ref,
          amount: tx.amount,
          method: tx.method,
          status: tx.status,
          timestamp: tx.timestamp,
          transactionId: tx.transactionId,
          senderName: tx.senderName,
          senderPhone: tx.senderPhone
        });
      }
    });

    // Sort newer first
    list.sort((a, b) => b.timestamp - a.timestamp);
    res.json(list);
  });

  // POST: Admin Approve P2P deposit
  app.post('/api/pay/p2p-approve', (req, res) => {
    const { tx_ref } = req.body;
    const tx = localTxStore.get(tx_ref);
    if (tx) {
      tx.status = 'success';
      localTxStore.set(tx_ref, tx);
      console.log(`[P2P Approved] Ref: ${tx_ref}. Player balance will auto-credit next poll.`);
      return res.json({ status: 'success', message: 'ክፍያው በተሳካ ሁኔታ ጸድቋል! የተጫዋቹ ቀሪ ሂሳብ ይሞላል።' });
    }
    return res.status(404).json({ error: 'not_found', message: 'ይህ ግብይት አልተገኘም።' });
  });

  // POST: Admin Decline P2P deposit
  app.post('/api/pay/p2p-decline', (req, res) => {
    const { tx_ref } = req.body;
    const tx = localTxStore.get(tx_ref);
    if (tx) {
      tx.status = 'failed';
      localTxStore.set(tx_ref, tx);
      console.log(`[P2P Declined] Ref: ${tx_ref}. Rejected.`);
      return res.json({ status: 'success', message: 'የማረጋገጫ ረቂቁ ውድቅ ተደርጓል።' });
    }
    return res.status(404).json({ error: 'not_found', message: 'ይህ ግብይት አልተገኘም።' });
  });

  // POST: Initialize payment with either Chapa API or Sandbox simulation
  app.post('/api/pay/initialize', async (req, res) => {
    try {
      const { amount, method, email, firstName, lastName } = req.body;
      
      const amountVal = parseFloat(amount);
      if (isNaN(amountVal) || amountVal <= 0) {
        return res.status(400).json({ error: 'invalid_amount', message: 'ቀሪ ሂሳብ ለማስገባት ትክክለኛ የብር መጠን ያስገቡ!' });
      }

      // Generate unique transaction reference
      const txRef = `tx-habesha-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const resolvedEmail = email || 'guest_player@habeshabingo.com';
      const resolvedFirst = firstName || 'የቢንጎ';
      const resolvedLast = lastName || 'ተጫዋች';

      const chapaKey = process.env.CHAPA_SECRET_KEY;
      const baseUrl = process.env.APP_URL || `http://localhost:3000`;

      // Save to local temporary memory state
      localTxStore.set(txRef, {
        amount: amountVal,
        method: method || 'telebirr',
        status: 'pending',
        timestamp: Date.now()
      });

      if (chapaKey && chapaKey.trim() !== '') {
        console.log(`[Chapa API] Initializing real payment for ${amountVal} ETB. Ref: ${txRef}`);
        
        // Dynamic webhook/callback and return urls
        const returnUrl = `${baseUrl}?tx_ref=${txRef}&payment_status=verifying`;
        const callbackUrl = `${baseUrl}/api/pay/webhook`;

        const response = await fetch('https://api.chapa.co/v1/transaction/initialize', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${chapaKey.trim()}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            amount: amountVal.toString(),
            currency: 'ETB',
            email: resolvedEmail,
            first_name: resolvedFirst,
            last_name: resolvedLast,
            tx_ref: txRef,
            callback_url: callbackUrl,
            return_url: returnUrl,
            customization: {
              title: 'Habesha Bingo Deposit',
              description: `Deposit to Habesha Bingo wallet via ${method}`
            }
          })
        });

        const data = await response.json() as any;

        if (response.ok && data.status === 'success') {
          return res.json({
            status: 'success',
            tx_ref: txRef,
            checkout_url: data.data.checkout_url,
            is_mock: false
          });
        } else {
          console.error('[Chapa API Error]', data);
          return res.status(502).json({
            error: 'chapa_init_failed',
            message: data.message || 'ከChapa መክፈያ አገናኝ ጋር መገናኘት አልተቻለም።',
            details: data
          });
        }
      } else {
        // --- SANDBOX SIMULATED MODE ---
        console.log(`[Sandbox Payment] Simulating payment initialize for ${amountVal} ETB via ${method}. Ref: ${txRef}`);
        
        // Mock gateway URL hosted on our own server
        const mockCheckoutUrl = `/api/pay/mock-checkout?tx_ref=${txRef}`;
        return res.json({
          status: 'success',
          tx_ref: txRef,
          checkout_url: mockCheckoutUrl,
          is_mock: true
        });
      }
    } catch (err: any) {
      console.error('[Initialize API Error]', err);
      return res.status(500).json({ error: 'server_error', message: err.message || 'ያልታወቀ ስህተት አጋጥሟል።' });
    }
  });

  // GET: Verify transaction status
  app.get('/api/pay/verify/:tx_ref', async (req, res) => {
    try {
      const { tx_ref } = req.params;
      const tx = localTxStore.get(tx_ref);

      const chapaKey = process.env.CHAPA_SECRET_KEY;

      if (chapaKey && chapaKey.trim() !== '') {
        console.log(`[Chapa API] Verifying real transaction status for Ref: ${tx_ref}`);
        const response = await fetch(`https://api.chapa.co/v1/transaction/verify/${tx_ref}`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${chapaKey.trim()}`
          }
        });

        const data = await response.json() as any;

        if (response.ok && data.status === 'success' && data.data && data.data.status === 'success') {
          // Update local status in memory
          if (tx) {
            tx.status = 'success';
          }
          return res.json({
            status: 'success',
            verified: true,
            amount: parseFloat(data.data.amount),
            method: data.data.method || 'telebirr',
            is_mock: false
          });
        } else {
          return res.json({
            status: 'success',
            verified: false,
            message: data.message || 'ክፍያው ገና አልተጠናቀቀም።',
            is_mock: false
          });
        }
      } else {
        // --- SANDBOX SIMULATED VERIFICATION ---
        if (!tx) {
          return res.status(404).json({ error: 'not_found', message: 'ለማረጋገጥ የቀረበው የግብይት መለያ ቁጥር አልተገኘም።' });
        }

        if (tx.status === 'success') {
          return res.json({
            status: 'success',
            verified: true,
            amount: tx.amount,
            method: tx.method,
            is_mock: true
          });
        } else {
          return res.json({
            status: 'success',
            verified: false,
            message: 'ክፍያው ገና አልተጠናቀቀም (በሂደት ላይ)።',
            is_mock: true
          });
        }
      }
    } catch (err: any) {
      console.error('[Verify API Error]', err);
      return res.status(500).json({ error: 'server_error', message: err.message || 'የማረጋገጫ ሂደቱ ላይ ስህተት ተከስቷል።' });
    }
  });

  // GET: Beautiful self-contained mock checkout screen for Simulation mode
  app.get('/api/pay/mock-checkout', (req, res) => {
    const { tx_ref } = req.query;
    if (!tx_ref) {
      return res.status(400).send('<h2>ያልተሟላ መረጃ! የግብይት Ref ያስፈልጋል።</h2>');
    }

    const tx = localTxStore.get(tx_ref as string);
    if (!tx) {
      return res.status(404).send('<h2>ግብይቱ አልተገኘም! ምናልባት ጊዜ አልፎበታል።</h2>');
    }

    const methodLabel = tx.method === 'telebirr' ? 'Telebirr 📲' : 'CBE Birr 🏦';

    // Output lovely Chapa-like simulation UI
    res.setHeader('Content-Type', 'text/html');
    res.send(`
      <!DOCTYPE html>
      <html lang="am">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Chapa Secure Gateway - Simulated Mode</title>
        <link href="https://cdn.jsdelivr.net/npm/tailwindcss@2.2.19/dist/tailwind.min.css" rel="stylesheet">
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;700&display=swap');
          body {
            font-family: 'Space Grotesk', -apple-system, sans-serif;
            background: #020617;
          }
        </style>
      </head>
      <body class="min-h-screen text-slate-100 flex items-center justify-center p-4">
        <div class="bg-slate-900 border border-slate-850 w-full max-w-md rounded-3xl p-6 shadow-2xl relative text-center">
          
          <!-- Chapa Badge -->
          <div class="flex items-center justify-center gap-2 mb-6">
            <span class="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-400 to-yellow-400 flex items-center justify-center text-slate-950 font-black text-xl">C</span>
            <span class="text-xl font-bold tracking-tight text-white font-mono">chapa <span class="text-yellow-400 text-xs font-black uppercase tracking-widest bg-yellow-500/10 border border-yellow-500/20 px-1.5 py-0.5 rounded ml-1">Simulated Gate</span></span>
          </div>

          <div class="bg-indigo-950/40 border border-indigo-500/30 rounded-2xl p-4 mb-6 leading-relaxed">
            <p class="text-xs text-indigo-400 font-extrabold tracking-wider uppercase mb-1">💡 ሲሙሌሽን ክፍያ ማሳሰቢያ</p>
            <p class="text-xs text-indigo-200">ይህ የ Chapa መክፈያ ስርዓት ሲሙሌተር ነው። እውነተኛ ገንዘብዎን አያስከፍሉም። የልማት ስራን ለመፈተሽ ይረዳል።</p>
          </div>

          <div class="space-y-4 mb-6 text-left bg-slate-950 rounded-2xl p-4 border border-slate-800">
            <div>
              <span class="text-[10px] text-slate-500 uppercase tracking-widest block font-bold">ለመክፈል የተዘጋጀ መጠን</span>
              <span class="text-2xl font-mono font-black text-green-400 tracking-tight">${tx.amount.toLocaleString()} <span class="text-xs font-sans text-slate-300">ETB</span></span>
            </div>

            <div class="grid grid-cols-2 gap-4 pt-2 border-t border-slate-850">
              <div>
                <span class="text-[9px] text-slate-500 uppercase tracking-widest block font-bold">የመክፈያ ዘዴ</span>
                <span class="text-xs font-bold text-slate-200">${methodLabel}</span>
              </div>
              <div>
                <span class="text-[9px] text-slate-500 uppercase tracking-widest block font-bold">መለያ ቁጥር (Ref)</span>
                <span class="text-[9px] font-mono text-slate-400 block break-all font-bold">${tx_ref}</span>
              </div>
            </div>
          </div>

          <form id="paymentForm" class="space-y-3">
            <button
              type="submit"
              class="w-full bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-black py-4.5 rounded-2xl transition-all shadow-xl shadow-yellow-500/20 text-sm tracking-wider uppercase cursor-pointer"
            >
              ክፍያውን ፈጽም (Simulate Success)
            </button>
            <button
              type="button"
              onclick="window.close()"
              class="w-full bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-3 rounded-2xl transition-all text-xs cursor-pointer"
            >
              አቋርጥና ተመለስ
            </button>
          </form>

          <footer class="mt-6 text-[10px] text-slate-500">
            በ Chapa Secure SSL ኢንክሪፕሽን የተጠበቀ
          </footer>
        </div>

        <script>
          document.getElementById('paymentForm').addEventListener('submit', function(e) {
            e.preventDefault();
            
            // Mark payment as success in internal map via a backend verified call
            fetch('/api/pay/complete-simulated?tx_ref=${tx_ref}', { method: 'POST' })
              .then(res => res.json())
              .then(data => {
                if (data.status === 'success') {
                  const targetButton = e.target.querySelector('button[type="submit"]');
                  targetButton.disabled = true;
                  targetButton.innerText = '✅ ክፍያው በተሳካ ሁኔታ ተጠናቋል!';
                  targetButton.className = 'w-full bg-green-500 text-slate-950 font-black py-4.5 rounded-2xl cursor-default';
                  setTimeout(function() {
                    window.close();
                  }, 1200);
                }
              })
              .catch(err => {
                alert('የተከሰተ ስህተት፡ ' + err.message);
              });
          });
        </script>
      </body>
      </html>
    `);
  });

  // POST: Change tx mode to success
  app.post('/api/pay/complete-simulated', (req, res) => {
    const { tx_ref } = req.query;
    const tx = localTxStore.get(tx_ref as string);
    if (tx) {
      tx.status = 'success';
      localTxStore.set(tx_ref as string, tx);
      console.log(`[Sandbox Payment] Transaction marked SUCCESS. Ref: ${tx_ref}`);
      return res.json({ status: 'success' });
    }
    return res.status(404).json({ error: 'not_found' });
  });

  // POST: Webhook handler for Chapa
  app.post('/api/pay/webhook', async (req, res) => {
    try {
      // Chapa webhooks will POST payload containing chapa signature or standard fields
      const { reference, status, amount } = req.body;
      console.log(`[Chapa Webhook Received] Ref: ${reference}, Status: ${status}, Amount: ${amount}`);
      
      const tx = localTxStore.get(reference);
      if (tx) {
        if (status === 'success') {
          tx.status = 'success';
          localTxStore.set(reference, tx);
        } else {
          tx.status = 'failed';
          localTxStore.set(reference, tx);
        }
      }
      return res.json({ status: 'received' });
    } catch (err) {
      console.error('[Chapa Webhook Error]', err);
      return res.status(500).end();
    }
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    
    app.use(vite.middlewares);
  } else {
    // Production Mode: Serve built dist folder
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  if (!process.env.VERCEL) {
    const port = process.env.PORT || 3000;
    app.listen(Number(port), "0.0.0.0", () => {
      console.log(`[Habesha Bingo Server] running on http://localhost:${port} (Mode: ${process.env.NODE_ENV})`);
    });
  }
}

startServer();

export default app;
