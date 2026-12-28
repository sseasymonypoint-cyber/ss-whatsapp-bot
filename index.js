const express = require("express");
const app = express();
app.use(express.json());

const ACCESS_TOKEN = process.env.ACCESS_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || "ss_bot_2026";
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const OWNER_NUMBER = process.env.OWNER_NUMBER || "917678492578";
const WABA_ID = "1202228375478027";

// Personal numbers jinko bot reply NAHI karega (91 ke saath, bina +)
const IGNORED_NUMBERS = [
  // "9198XXXXXXXX",
];

const lastServiceByUser = new Map();

const SERVICE_NAMES = {
  "1": "PAN Card",
  "2": "Aadhaar Card",
  "3": "Voter ID",
  "4": "Tata Power (All Work)",
  "5": "Insurance"
};

const REPLIES = {
  "1": `*1. PAN Card Services:*\n• Naya PAN Card Apply\n• Name / DOB / Photo / Sign Correction\n• Aadhaar–PAN Link / Reprint\n\n*Documents:* Aadhaar Card (Mobile Linked), 2 Passport Photo, aur Purana PAN (correction ke liye).\nDocuments ka *photo/PDF* yahan bhej sakte hain. Menu ke liye *Hi* likhein.`,
  "2": `*2. Aadhaar Card Services:*\n• Name / Address / DOB Update\n• Mobile Number Link / PVC Print\n\n*Documents:* Purana Aadhaar Card + ID/Address Proof (PAN / Birth Certificate / Light Bill / Ration Card / Gazette).\n*Note:* Biometric/OTP ke liye center par aana zaroori hai.\n\nDocuments check karwane ke liye photo/PDF yahan bhejein. Menu ke liye *Hi* likhein.`,
  "3": `*3. Voter ID Services:*\n• Naya Voter ID Apply\n• Name / Address / Photo Correction\n• Download & PVC Card Print\n\n*Documents:* Aadhaar Card, 1 Passport Photo, Age & Address Proof.\nDocuments ka photo/PDF yahan bhejein. Menu ke liye *Hi* likhein.`,
  "4": `*4. Tata Power (All Work):*\n• New Electricity Meter Apply\n• Name Transfer / Load Change\n• Bill Payment & Bill Download\n• Complaint & Other Tata Power Services\n\n*Details bhejein:* Apna *Consumer Number (CA Number)*, bill ki photo ya kaam likh kar yahan bhej dein. Menu ke liye *Hi* likhein.`,
  "5": `*5. Insurance Services:*\n• Bike / Car Insurance (Third-Party & Comprehensive)\n• Commercial Vehicle Insurance & Renewal\n\nQuote jaanne ke liye apni *Gaadi ka Number (RC Photo)* aur purani policy (agar ho) yahan bhej dein. Menu ke liye *Hi* likhein.`
};

function isShopOpen() {
  const ist = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
  const day = ist.getDay();
  const hour = ist.getHours();
  return day !== 0 && hour >= 9 && hour < 21;
}

async function sendWhatsApp(payload) {
  const url = `https://graph.facebook.com/v25.0/${PHONE_NUMBER_ID}/messages`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${ACCESS_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ messaging_product: "whatsapp", ...payload })
  });
  const text = await res.text();
  if (!res.ok) console.error("WhatsApp Error:", text);
  return text;
}

async function sendMenu(to) {
  return sendWhatsApp({
    to,
    type: "interactive",
    interactive: {
      type: "list",
      body: {
        text: "🙏 नमस्कार! Welcome to *SS EASY MONEY POINT*.\nकृपया नीचे बटन दबाकर अपनी सेवा चुनें (या नंबर 1–5 भेजें):"
      },
      action: {
        button: "Services Dekhein",
        sections: [
          {
            title: "Hamari Services",
            rows: [
              { id: "1", title: "1. PAN Card" },
              { id: "2", title: "2. Aadhaar Card" },
              { id: "3", title: "3. Voter ID" },
              { id: "4", title: "4. Tata Power (All Work)" },
              { id: "5", title: "5. Insurance" }
            ]
          }
        ]
      }
    }
  });
}

async function askCenterAI(question) {
  if (!GEMINI_API_KEY) return "Menu dekhne ke liye *Hi* likhein ya +91 76784 92578 par call karein.";

  const systemPrompt = `Tu "SS EASY MONEY POINT" ka official WhatsApp assistant hai.
Timings: Somwar se Shaniwar, subah 9:00 se raat 9:00 baje tak (Sunday band).
Phone: +91 76784 92578.
Services: PAN Card, Aadhaar Card, Voter ID, Tata Power (all electricity work: bill payment, new meter, name transfer, load change), aur Vehicle Insurance.

RULES:
1. Sirf inhi 5 services, documents, timing aur process ke sawalon ka jawab do.
2. Kisi bhi alag topic (cricket, movies, jokes, coding, news, math, politics) par sirf itna kaho: "Maaf kijiye, main sirf SS EASY MONEY POINT ki services (PAN Card, Aadhaar Card, Voter ID, Tata Power, Insurance) ke baare mein madad kar sakta hoon."
3. Exact fees apne man se mat batao—center number (+91 76784 92578) par call karne bolo.
4. Kabhi Aadhaar OTP mat maango.
5. Jawab chhota (2–4 lines) aur simple Hinglish mein do.`;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: question }] }]
    })
  });
  if (!res.ok) return "Menu ke liye *Hi* likhein ya +91 76784 92578 par call karein.";
  const data = await res.json();
  return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "Menu ke liye *Hi* likhein.";
}

app.get("/", (req, res) => res.send("SS EASY MONEY POINT Bot is live!"));

app.get("/privacy", (req, res) =>
  res.send(
    "<h2>Privacy Policy - SS EASY MONEY POINT</h2><p>Customer messages and documents sent on WhatsApp are used only to provide requested PAN, Aadhaar, Voter ID, Tata Power, and Insurance services. We never sell personal data or ask for Aadhaar OTPs. Contact: +91 76784 92578.</p>"
  )
);

// 1-click Meta WABA Subscribe
app.get("/subscribe", async (req, res) => {
  const r = await fetch(`https://graph.facebook.com/v25.0/${WABA_ID}/subscribed_apps`, {
    method: "POST",
    headers: { Authorization: `Bearer ${ACCESS_TOKEN}` }
  });
  res.send(await r.text());
});

// 1-click Direct Menu Test to Owner WhatsApp
app.get("/test", async (req, res) => {
  const result = await sendMenu(OWNER_NUMBER);
  res.send(result);
});

app.get("/webhook", (req, res) => {
  if (req.query["hub.mode"] === "subscribe" && req.query["hub.verify_token"] === VERIFY_TOKEN) {
    return res.status(200).send(req.query["hub.challenge"]);
  }
  return res.sendStatus(403);
});

app.post("/webhook", async (req, res) => {
  res.sendStatus(200);
  console.log("INCOMING:", JSON.stringify(req.body));
  try {
    const value = req.body.entry?.[0]?.changes?.[0]?.value;
    const msg = value?.messages?.[0];
    if (!msg) return;

    const from = msg.from;
    const name = value?.contacts?.[0]?.profile?.name || "Customer";
    if (IGNORED_NUMBERS.includes(from)) return;

    if (msg.type === "image" || msg.type === "document") {
      const label = lastServiceByUser.get(from) || "General Enquiry";
      const caption = `📄 *Naya Document!*\nCustomer: ${name} (+${from})\nService: ${label}`;

      if (msg.type === "image") {
        await sendWhatsApp({ to: OWNER_NUMBER, type: "image", image: { id: msg.image.id, caption } });
      } else {
        await sendWhatsApp({
          to: OWNER_NUMBER,
          type: "document",
          document: { id: msg.document.id, filename: msg.document.filename || "doc.pdf", caption }
        });
      }

      await sendWhatsApp({
        to: from,
        type: "text",
        text: { body: "✅ Dhanyavaad! Aapka document staff ko bhej diya gaya hai. *(OTP kabhi share na karein.)*" }
      });
      return;
    }

    let input = "";
    if (msg.type === "interactive" && msg.interactive?.list_reply) {
      input = msg.interactive.list_reply.id;
    } else if (msg.type === "text") {
      input = msg.text.body.trim();
    } else {
      return;
    }

    const lower = input.toLowerCase();

    if (["hi", "hii", "hello", "namaste", "namaskar", "menu", "start"].includes(lower)) {
      if (!isShopOpen()) {
        await sendWhatsApp({
          to: from,
          type: "text",
          text: { body: "🙏 *SS EASY MONEY POINT* abhi band hai (Mon–Sat, 9 AM–9 PM | Sunday band). Neeche se service dekh sakte hain—khulte hi reply milega!" }
        });
      }
      await sendMenu(from);
      return;
    }

    if (REPLIES[lower]) {
      lastServiceByUser.set(from, SERVICE_NAMES[lower]);
      await sendWhatsApp({ to: from, type: "text", text: { body: REPLIES[lower] } });
      return;
    }

    const aiReply = await askCenterAI(input);
    await sendWhatsApp({ to: from, type: "text", text: { body: aiReply } });
  } catch (err) {
    console.error("Bot error:", err);
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`SS Bot running on port ${PORT}`));
