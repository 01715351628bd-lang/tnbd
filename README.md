# বাংলাদেশ আইন অনুবাদক — Cloudflare Workers সংস্করণ

এই সংস্করণটি Cloudflare Workers + Workers Static Assets-এ চালানোর জন্য প্রস্তুত। শুধু Cloudflare Pages-এ HTML আপলোড করলে হবে না, কারণ Gemini অনুবাদের জন্য নিরাপদ server-side API প্রয়োজন। এই প্যাকেজে সেই Worker API-ও আছে।

## যা লাগবে
- Cloudflare account
- Google AI Studio থেকে Gemini API key: https://aistudio.google.com/api-keys
- Node.js 20 বা পরবর্তী সংস্করণ (নিজের কম্পিউটার থেকে CLI deploy করলে)

## Cloudflare-এ Deploy (সহজ CLI পদ্ধতি)
1. ZIP Extract করুন।
2. Cloudflare Dashboard-এ লগইন করুন: https://dash.cloudflare.com/
3. আপনার কম্পিউটারে Node.js ইনস্টল করে এই project folder-এ Terminal/Command Prompt খুলুন।
4. চালান:

```bash
npm install
npx wrangler login
```

5. Gemini key নিরাপদ Secret হিসেবে যোগ করুন:

```bash
npx wrangler secret put GEMINI_API_KEY
```

টার্মিনাল key চাইলে Google AI Studio থেকে নেওয়া key paste করে Enter চাপুন। Key কোনো কোড বা GitHub ফাইলে রাখবেন না।

6. Deploy করুন:

```bash
npm run deploy
```

7. সফল হলে Cloudflare একটি `https://bd-law-translator.<your-subdomain>.workers.dev` ঠিকানা দেখাবে। মোবাইল Chrome-এ সেই লিংক খুলুন।

## GitHub দিয়ে deploy করতে চাইলে
- ZIP-এর ভেতরের ফাইলগুলো GitHub repository-তে upload করুন। `.dev.vars` বা `.env` এবং API key upload করবেন না।
- Cloudflare Dashboard → Workers & Pages → Create → Workers → Connect to Git বেছে repository connect করুন।
- Build/deploy command `npm run deploy` দিন; build command প্রয়োজন নেই (Wrangler install dependency হিসেবে হয়)।
- Worker Settings → Variables and Secrets-এ `GEMINI_API_KEY`-কে Secret হিসেবে যোগ করুন। `GEMINI_MODEL` চাইলে plain variable হিসেবে `gemini-2.5-flash-lite` দিন।
- Build system-এ dependency install এবং Wrangler v4 ব্যবহার নিশ্চিত করুন।

## Public abuse protection
- Worker Rate Limiting binding: প্রতি IP-তে প্রতি ৬০ সেকেন্ডে ৫টি অনুবাদ request (Cloudflare-এর rate limiter approximate এবং data-center অনুযায়ী আলাদা হতে পারে)।
- প্রতি request-এ সর্বোচ্চ ১২টি section এবং 256 KB JSON body।
- Gemini key server-side Secret; browser-এ পাঠানো হয় না।
- এটি basic protection, সম্পূর্ণ abuse-proof নয়। Public launch-এর আগে Cloudflare Turnstile, user login/quotas এবং Google AI Studio usage monitoring যোগ করা ভালো। Mobile carrier/shared IP-তে একই IP limit-এর কারণে একাধিক ব্যবহারকারী একসঙ্গে limit পেতে পারেন।

## গুরুত্বপূর্ণ সীমাবদ্ধতা
- আইন/ডকুমেন্টের Library এখনো browser localStorage-এ থাকে। একই browser-এ থাকবে; আলাদা ফোন/কম্পিউটারের মধ্যে sync হয় না।
- PDF/DOCX OCR ও export-এর কিছু library CDN থেকে লোড হয়; ইন্টারনেট সংযোগ লাগবে।
- BDLaws-এর স্বয়ংক্রিয় fetch CORS/access restriction-এর কারণে ব্যর্থ হতে পারে; তখন manual paste বা file upload ব্যবহার করুন।
- অনুবাদ AI-নির্ভর অনানুষ্ঠানিক অনুবাদ; সরকারি/প্রামাণিক বাংলা আইনপাঠ নয়। আইনি কাজে মূল সরকারি গেজেট ও আইন যাচাই করুন।
- Gemini Free Tier-এর quota, model access ও data terms পরিবর্তিত হতে পারে। গোপনীয়/সংবেদনশীল নথি পাঠানোর আগে Google-এর বর্তমান শর্তাবলি যাচাই করুন।
