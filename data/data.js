/**
 * Local file:// companion mirror of data.json so opening index.html directly
 * from disk works with zero CORS errors, while HTTP mode fetches ./data.json.
 */
(function (root) {
  const ELECTIVE_DB = {
    "programs": [
      {
        "code": "CS-AI",
        "name": "Computer Science (Artificial Intelligence)",
        "keywords": [
          "ai", "artificial intelligence", "cs-ai", "cs ai", "csai", "intelligent systems",
          "machine learning", "ml", "deep learning", "data science", "neural network",
          "neural networks", "smart system", "smart systems", "ai course", "ai major", "ai degree",
          "ai track", "ai stream", "ai student", "study ai", "learn ai", "robotics major",
          "computer vision major", "nlp major", "generative ai", "genai", "future tech",
          "smart tech", "brain tech", "chatgpt", "chat gpt", "openai", "gemini ai", "copilot",
          "siri", "alexa", "google assistant", "self driving", "self driving car",
          "driverless car", "robot", "robots", "build robots", "make robots", "smart robots",
          "robot brain", "drones", "flying drones", "face recognition", "face unlock",
          "facial recognition", "recognise faces", "recognize faces", "image recognition",
          "photo recognition", "ai art", "ai images", "deepfake", "deepfakes", "midjourney",
          "chatbot", "chatbots", "talking computer", "thinking machines", "teach computers",
          "teach machines", "machines that learn", "learn from data", "predict future",
          "predictions", "prediction model", "recommendation system", "netflix recommendations",
          "youtube algorithm", "tiktok algorithm", "spotify recommendations", "spam filter",
          "voice assistant", "voice recognition", "speech recognition", "translate languages",
          "language translation", "big data", "data analysis", "data analyst", "data scientist",
          "analyse data", "analyze data", "make charts", "statistics", "i like robots",
          "i like ai", "i love ai", "i like data", "i like maths", "computers that think",
          "computers that learn", "computer brain", "smart computers", "artificial brain",
          "reinforcement learning", "computer vision", "language models"
        ]
      },
      {
        "code": "CS-SEC",
        "name": "Computer Science (Cyber Security)",
        "keywords": [
          "security", "cyber", "cybersecurity", "cyber security", "cs-sec", "cs sec", "cssec",
          "network security", "cyber something", "cyber tech", "cyber defense", "cyber crime",
          "cybercrime", "infosec", "info sec", "information security", "ethical hacking",
          "hacking course", "hacker track", "online safety", "internet safety", "protect data",
          "data protection", "digital safety", "security major", "security course", "cyber course",
          "cyber major", "security student", "hacker", "hackers", "hacking", "hacked",
          "got hacked", "hacked account", "account hacked", "stop hackers", "catch hackers",
          "be a hacker", "good hacker", "white hat", "black hat", "bug bounty",
          "password security", "weak passwords", "password cracking", "crack passwords",
          "protect passwords", "protect accounts", "account security", "stolen accounts",
          "identity theft", "stolen data", "data breach", "data leak", "leaked data", "phishing",
          "scam emails", "fake emails", "scammers", "online scams", "online fraud", "fraud",
          "fake websites", "virus", "viruses", "computer virus", "malware", "ransomware",
          "spyware", "trojan", "antivirus", "being spied", "privacy", "online privacy",
          "protect privacy", "private messages", "secret messages", "secret codes", "encryption",
          "encrypt", "ciphers", "cryptography", "firewall", "firewalls", "vpn", "wifi security",
          "wifi hacking", "hack wifi", "wifi password", "network defense", "digital forensics",
          "forensics", "cyber detective", "digital detective", "catch criminals",
          "crime investigation", "investigate hacks", "penetration testing", "pentest",
          "pentesting", "red team", "blue team", "dark web", "stop attacks", "cyber attack",
          "cyber attacks", "ddos", "keep data safe", "stay safe online", "lock files",
          "i like hacking", "i like security", "i like mysteries"
        ]
      },
      {
        "code": "SE",
        "name": "Software Engineering",
        "keywords": [
          "software", "se", "software engineering", "software engineer", "web", "app dev",
          "coding", "programming", "programmer", "developer", "dev", "web dev", "web development",
          "app development", "making apps", "build apps", "build website", "website", "websites",
          "frontend", "backend", "fullstack", "full stack", "software course", "software major",
          "se course", "se major", "se student", "system builder", "it dev", "make an app",
          "make apps", "make app", "build an app", "create an app", "app idea", "app ideas",
          "mobile app", "mobile apps", "phone app", "phone apps", "iphone app", "android app",
          "ios app", "app store", "play store", "make website", "make websites", "create website",
          "create websites", "build websites", "my own website", "portfolio website",
          "personal website", "online shop", "online store", "ecommerce", "e-commerce",
          "shopping website", "booking app", "booking system", "login page", "sign up page",
          "html", "css", "javascript", "react", "java", "wordpress", "wix", "shopify",
          "video game", "video games", "make games", "make a game", "game development",
          "game developer", "game dev", "game design", "unity", "unreal", "minecraft", "roblox",
          "3d games", "design games", "cloud computing", "cloud servers", "deploy apps",
          "put online", "host website", "web hosting", "docker", "kubernetes", "devops",
          "microservices", "api", "apis", "rest api", "database", "databases", "sql",
          "system design", "software architecture", "big systems", "company systems",
          "banking system", "tech lead", "tech startup", "learn coding", "learn to code",
          "write code", "i like coding", "i like apps", "i like building", "build things",
          "make software", "create software", "software developer", "app developer",
          "web developer", "ui design", "ux design", "user interface", "user experience", "figma",
          "responsive design"
        ]
      }
    ],
    "electives": [
      {
        "subjectCode": "CSF4101",
        "title": "Computer Vision & Image Processing",
        "allowedProgram": "CS-AI",
        "credits": 3,
        "description": "Covers image filtering, feature extraction, convolutional neural networks, and object detection pipelines. Students build real-time visual recognition applications using modern deep learning frameworks. If you are curious how a phone unlocks with your face or how a car can see the road, this is the course for you.",
        "tags": [
          "vision", "computer vision", "image", "images", "image processing", "opencv", "cnn",
          "pytorch", "tensorflow", "object detection", "face recognition", "camera", "video",
          "yolo", "segmentation", "ocr", "deep learning", "neural networks", "pixels",
          "feature extraction", "classification", "medical imaging", "biometrics", "perception",
          "augmented reality", "virtual reality", "ar", "vr", "face unlock",
          "unlock phone with face", "photo", "photos", "picture", "pictures", "selfie", "selfies",
          "face", "faces", "eyes", "see", "sight", "scan", "scanning", "read text from photos",
          "read handwriting", "scan documents", "qr code", "barcode", "fingerprint",
          "detect objects", "spot people", "count people", "security camera", "cctv",
          "license plate", "number plate", "snapchat filters", "instagram filters",
          "photo filters", "beauty filter", "deepfake", "fake photo", "edited photo", "photoshop",
          "x-ray", "medical scan", "tumor detection", "cat or dog", "recognise objects",
          "recognize faces", "smart camera", "google lens", "tag friends in photos",
          "video analysis", "motion tracking", "drawing", "sketch"
        ]
      },
      {
        "subjectCode": "CSF4102",
        "title": "Natural Language Processing",
        "allowedProgram": "CS-AI",
        "credits": 3,
        "description": "Explores text tokenization, sequence modeling, transformer architectures, and conversational AI systems. Students design chatbots, sentiment analyzers, and retrieval-augmented language applications. If you want computers that can talk, write, translate, or answer questions like ChatGPT and Siri, this is the course for you.",
        "tags": [
          "nlp", "natural language", "language", "chatbot", "chatbots", "llm", "llms",
          "large language models", "gpt", "chatgpt", "gemini", "claude", "copilot", "transformers",
          "huggingface", "bert", "text mining", "sentiment analysis", "tokenization", "rag",
          "embeddings", "translation", "summarization", "speech recognition", "voice assistant",
          "conversational ai", "prompt engineering", "generative ai", "semantic search",
          "question answering", "linguistics", "ai assistant", "chat", "chatting", "talk",
          "talking", "voice", "speak", "speaking", "words", "translate", "translator", "reply",
          "writing", "essay", "essays", "stories", "write for me", "autocomplete", "autocorrect",
          "grammar check", "spell check", "siri", "alexa", "google assistant",
          "customer service bot", "answer questions", "read reviews",
          "understand emotions in text", "angry comments", "social media comments", "fake news",
          "summarise articles", "subtitles", "captions", "text messages", "emails", "email reply",
          "smart reply", "voice commands", "talk to computer", "computer that talks",
          "language learning", "duolingo", "google translate", "whatsapp bot", "telegram bot",
          "discord bot"
        ]
      },
      {
        "subjectCode": "CSF4103",
        "title": "Autonomous Robotics & Control",
        "allowedProgram": "CS-AI",
        "credits": 3,
        "description": "Introduces kinematics, sensor fusion, SLAM navigation, and reinforcement learning for autonomous agents. Students simulate and program intelligent robotic controllers using ROS2. If you dream of building robots, drones, or self-driving cars that decide things on their own, this is the course for you.",
        "tags": [
          "agent", "agents", "ai agent", "ai agents", "autonomous agent", "agentic ai",
          "multi-agent", "robotics", "robot", "robots", "ros", "ros2", "autonomous", "autonomy",
          "slam", "navigation", "path planning", "reinforcement learning", "rl", "q-learning",
          "policy gradient", "mdp", "control systems", "pid", "sensors", "lidar", "kinematics",
          "drone", "drones", "self driving", "self driving car", "simulation", "build a robot",
          "robot arm", "robot dog", "robot vacuum", "roomba", "delivery robot", "warehouse robot",
          "factory robot", "humanoid", "walking robot", "teach a robot to walk", "fly", "flying",
          "move", "moving", "helper", "smart bot", "learn by trial and error", "learn by trying",
          "game characters", "game bots", "ai plays games", "beat video games", "chess ai",
          "alphago", "tesla autopilot", "autopilot", "avoid obstacles", "find the way", "gps",
          "balance", "arduino", "raspberry pi", "motors", "wheels", "smart home", "smart devices",
          "mars rover", "rescue robot"
        ]
      },
      {
        "subjectCode": "CSF4104",
        "title": "Machine Learning Fundamentals",
        "allowedProgram": "CS-AI",
        "credits": 3,
        "description": "Introduces supervised and unsupervised learning, regression, classification, clustering, and model evaluation using Python. Students train, test, and tune models on real datasets and learn why models overfit. If you want to teach a computer to learn from examples and make predictions, like Netflix suggestions or spam filters, this is the course for you.",
        "tags": [
          "machine learning", "ml", "supervised learning", "unsupervised learning", "regression",
          "classification", "clustering", "decision tree", "random forest", "svm", "naive bayes",
          "k-means", "scikit-learn", "sklearn", "training data", "model", "models",
          "model training", "overfitting", "features", "labels", "neural network",
          "gradient descent", "accuracy", "feature engineering", "cross validation", "python",
          "learn from examples", "learn from data", "teach computers", "teach a computer",
          "machines that learn", "predict", "prediction", "predictions", "predict the future",
          "forecast", "guess", "guess what happens next", "estimate", "house prices",
          "price prediction", "stock prediction", "weather prediction", "recommend",
          "recommendation", "recommendations", "recommendation system", "netflix",
          "youtube algorithm", "tiktok algorithm", "spotify", "shopping suggestions",
          "spam filter", "junk email", "fraud detection", "credit score", "loan approval",
          "will it rain", "sort things into groups", "group similar customers", "maths", "math",
          "algebra", "probability", "learning computer"
        ]
      },
      {
        "subjectCode": "CSF4105",
        "title": "Data Science & Analytics",
        "allowedProgram": "CS-AI",
        "credits": 3,
        "description": "Teaches data cleaning, exploratory analysis, statistics, visualization, and dashboards using Python, SQL, and spreadsheets. Students turn raw datasets into clear charts and business insights. If you like numbers, patterns, and answering questions like what sells best or why customers leave, this is the course for you.",
        "tags": [
          "data science", "data analytics", "data analysis", "data analyst", "data scientist",
          "big data", "statistics", "statistical analysis", "pandas", "numpy", "python", "sql",
          "excel", "spreadsheet", "spreadsheets", "csv", "dashboard", "dashboards", "power bi",
          "tableau", "data visualization", "visualisation", "charts", "graphs", "bar chart",
          "pie chart", "reports", "reporting", "business intelligence", "kpi",
          "hypothesis testing", "correlation", "data cleaning", "data mining", "etl",
          "data warehouse", "numbers", "figures", "find patterns", "trends", "customer behaviour",
          "customer behavior", "shopping trends", "sales", "sales report", "profit",
          "business decisions", "make decisions with data", "survey", "surveys", "questionnaire",
          "social media analytics", "followers", "likes", "views", "sports statistics",
          "football stats", "election results", "covid numbers", "population", "health data",
          "patient records", "insights", "answer questions with data", "what sells best",
          "top products", "who buys what", "clean messy data", "organise data", "google sheets"
        ]
      },
      {
        "subjectCode": "CSS4201",
        "title": "Ethical Hacking & Penetration Testing",
        "allowedProgram": "CS-SEC",
        "credits": 3,
        "description": "Focuses on reconnaissance, vulnerability scanning, web exploitation, and post-exploitation methodologies. Students practice authorized penetration testing and write actionable security audit reports. If you want to think like a hacker so you can find weak spots before the bad guys do, this is the course for you.",
        "tags": [
          "hacking", "hacker", "hackers", "ethical hacking", "pentest", "pentesting",
          "penetration testing", "kali", "kali linux", "metasploit", "burp suite", "nmap", "owasp",
          "sql injection", "xss", "csrf", "exploit", "exploits", "vulnerability",
          "vulnerabilities", "red team", "offensive security", "bug bounty", "ctf",
          "capture the flag", "reconnaissance", "privilege escalation", "web security",
          "security audit", "penetration tester", "hack", "hacked", "got hacked", "account hacked",
          "hacked account", "stolen account", "break in", "break into", "break into systems",
          "crack", "crack passwords", "password", "passwords", "weak password", "guess passwords",
          "password cracking", "weakness", "weak spots", "find weaknesses", "find bugs", "bugs",
          "trick", "tricks", "phishing", "fake emails", "social engineering", "scammers",
          "good hacker", "white hat", "legal hacking", "hack for good", "security holes",
          "instagram hacked", "facebook hacked", "gmail hacked", "hack wifi"
        ]
      },
      {
        "subjectCode": "CSS4202",
        "title": "Digital Forensics & Incident Response",
        "allowedProgram": "CS-SEC",
        "credits": 3,
        "description": "Teaches evidence acquisition, disk and memory forensics, log analysis, and incident containment workflows. Students investigate simulated cyber breaches and preserve chain-of-custody artifacts. If you like solving mysteries and working out who did it and how, this is the course for you.",
        "tags": [
          "forensics", "digital forensics", "incident", "incident response", "dfir", "breach",
          "data breach", "investigation", "investigate", "evidence", "chain of custody",
          "volatility", "autopsy", "memory dump", "disk forensics", "log analysis", "logs",
          "triage", "containment", "soc", "soc analyst", "threat hunting", "cybercrime", "edr",
          "artifacts", "root cause", "forensic investigator", "detective", "cyber detective",
          "digital detective", "clue", "clues", "trace", "track", "find who did it", "who did it",
          "who stole", "stolen", "steal", "stole data", "theft", "recover",
          "recover deleted files", "deleted files", "undelete", "hidden files", "crime",
          "crime scene", "police", "court", "lawyer", "evidence for court", "catch criminals",
          "catch the thief", "what happened", "after an attack", "cleanup after hack",
          "hacked company", "leaked data", "data leak", "deleted messages", "recover messages",
          "phone forensics", "mobile forensics", "email trace", "ip address", "track ip",
          "find the culprit", "mystery", "solve mysteries", "csi"
        ]
      },
      {
        "subjectCode": "CSS4203",
        "title": "Cloud & Network Defense",
        "allowedProgram": "CS-SEC",
        "credits": 3,
        "description": "Examines zero-trust networking, intrusion detection systems, cloud IAM hardening, and packet-level traffic analysis. Students configure resilient defense-in-depth architectures for enterprise workloads. If you want to keep wifi, company networks, and cloud servers safe from intruders, this is the course for you.",
        "tags": [
          "network", "networks", "network defense", "network security", "cloud security",
          "wireshark", "firewall", "firewalls", "zero trust", "siem", "ids", "ips",
          "intrusion detection", "packet analysis", "packets", "tcp", "vpn", "iam", "aws security",
          "azure security", "ddos", "hardening", "defense in depth", "blue team", "devsecops",
          "security architect", "wifi", "wi-fi", "router", "internet", "lock", "shield", "protect",
          "protect company", "protect network", "safe", "block", "guard", "traffic",
          "internet traffic", "suspicious traffic", "strangers on wifi", "stop strangers",
          "home network", "office network", "company network", "server safety",
          "keep servers safe", "cloud servers", "cloud storage", "google drive security",
          "stop attacks", "stop intruders", "intruders", "attackers", "defend", "defence",
          "defense", "secure company", "secure the cloud", "website down", "site crash attack",
          "vpn app", "public wifi", "coffee shop wifi"
        ]
      },
      {
        "subjectCode": "CSS4204",
        "title": "Cryptography & Secure Communications",
        "allowedProgram": "CS-SEC",
        "credits": 3,
        "description": "Covers symmetric and public-key encryption, hashing, digital signatures, key exchange, and secure protocols such as TLS. Students implement and break classic ciphers and examine how blockchain and end-to-end messaging work. If you like secret codes and want to know how WhatsApp, online banking, and Bitcoin keep things private, this is the course for you.",
        "tags": [
          "cryptography", "encryption", "decryption", "cipher", "ciphers", "aes", "rsa", "hashing",
          "hash", "sha", "digital signature", "signatures", "public key", "private key",
          "key exchange", "certificates", "pki", "tls", "ssl", "https", "end-to-end encryption",
          "e2ee", "zero knowledge", "blockchain", "bitcoin", "crypto", "cryptocurrency",
          "ethereum", "smart contracts", "steganography", "secret", "secrets", "secret messages",
          "secret code", "secret codes", "codes", "code breaking", "codebreaking", "decode",
          "encode", "enigma", "spy messages", "private messages", "private chat",
          "whatsapp privacy", "telegram", "signal app", "privacy", "keep chats private",
          "nobody can read", "lock files", "lock folder", "file protection", "password protect",
          "password manager", "protect passwords", "safe passwords", "two factor", "2fa", "otp",
          "online banking safety", "safe payments", "credit card safety", "digital wallet",
          "secure login"
        ]
      },
      {
        "subjectCode": "CSS4205",
        "title": "Malware Analysis & Threat Intelligence",
        "allowedProgram": "CS-SEC",
        "credits": 3,
        "description": "Teaches static and dynamic malware analysis, reverse engineering, sandboxing, and how to track threat actors using indicators of compromise. Students dissect real-world style samples in a safe lab. If you want to know how computer viruses and ransomware work and how to stop them, this is the course for you.",
        "tags": [
          "malware", "malware analysis", "virus", "viruses", "computer virus", "trojan", "worm",
          "worms", "ransomware", "spyware", "adware", "rootkit", "botnet", "keylogger", "backdoor",
          "reverse engineering", "sandbox", "disassembly", "ghidra", "ida pro", "yara",
          "indicators of compromise", "ioc", "threat intelligence", "threat actors", "apt",
          "mitre attack", "cyber threats", "malicious software", "malicious code", "payload",
          "obfuscation", "how viruses work", "pull apart a virus", "take apart a virus",
          "what does a virus do", "stop ransomware", "ransomware attack", "files locked ransom",
          "pay ransom", "hacker groups", "hacker gangs", "hackers tricks", "track hackers",
          "spy software", "stalkerware", "fake apps", "fake antivirus", "pop ups",
          "laptop acting weird", "slow computer", "computer infected", "infected", "infection",
          "antivirus", "anti virus", "scam software", "cyber warfare", "state hackers", "dark web",
          "dark web monitoring", "leaked passwords", "threat reports"
        ]
      },
      {
        "subjectCode": "SWE4301",
        "title": "Cloud-Native Microservices & DevOps",
        "allowedProgram": "SE",
        "credits": 3,
        "description": "Covers containerization, service orchestration, automated CI/CD pipelines, and distributed observability. Students deploy resilient microservices on cloud infrastructure using industry DevOps tooling. If you want your app to run online for thousands of users and update without breaking, this is the course for you.",
        "tags": [
          "microservices", "microservice", "devops", "docker", "containers", "containerization",
          "kubernetes", "k8s", "cicd", "ci/cd", "github actions", "jenkins", "terraform", "iac",
          "aws", "gcp", "azure", "cloud", "cloud native", "serverless", "observability",
          "prometheus", "grafana", "deployment", "pipeline", "pipelines", "load balancing",
          "scaling", "distributed systems", "sre", "cloud engineer", "server", "servers", "host",
          "hosting", "web hosting", "online", "put online", "put my app online", "go live",
          "deploy", "launch", "scale", "millions of users", "millions of visitors",
          "handle traffic", "site crashes", "app crashes", "keep app running", "always on",
          "never goes down", "update without breaking", "automatic updates", "release", "ship",
          "ship fast", "automate", "automatic", "auto", "fast releases", "run apps in the cloud",
          "rent servers", "amazon web services", "google cloud", "heroku", "vercel", "netlify",
          "linux", "command line", "terminal", "monitoring", "alerts", "backup"
        ]
      },
      {
        "subjectCode": "SWE4302",
        "title": "Mobile UX & Cross-Platform Development",
        "allowedProgram": "SE",
        "credits": 3,
        "description": "Focuses on mobile interaction patterns, offline-first state management, and cross-platform UI engineering. Students ship polished iOS and Android apps with native device integrations. If you want to make phone apps like TikTok, Grab, or Instagram that feel smooth and look good, this is the course for you.",
        "tags": [
          "mobile", "mobile app", "mobile apps", "app", "apps", "app dev", "flutter", "dart",
          "react native", "android", "ios", "swift", "kotlin", "cross platform", "mobile ux", "ui",
          "ux", "figma", "responsive", "animation", "animations", "offline sync",
          "push notifications", "app store", "play store", "smartphone", "phone app", "touch ui",
          "prototyping", "app developer", "phone", "iphone", "ipad", "tablet", "handphone", "hp",
          "screen", "screens", "button", "buttons", "touch", "tap", "swipe", "layout", "pretty",
          "smooth", "install", "download", "notifications", "tiktok", "instagram", "whatsapp",
          "grab", "uber", "food delivery app", "delivery app", "ride app", "banking app",
          "fitness app", "camera app", "photo app", "design phone screens", "nice looking apps",
          "easy to use", "user friendly", "make an app", "build an app", "app idea", "publish app",
          "app on phone", "dark mode", "widgets", "wearable", "smartwatch", "apple watch"
        ]
      },
      {
        "subjectCode": "SWE4303",
        "title": "Enterprise Software Architecture",
        "allowedProgram": "SE",
        "credits": 3,
        "description": "Explores domain-driven design, event-driven systems, API gateways, and high-availability patterns. Students architect maintainable large-scale software systems with clean modular boundaries. If you are interested in how big systems like banks, hospitals, and airlines are planned so many people can use them safely, this is the course for you.",
        "tags": [
          "architecture", "software architecture", "system design", "domain driven design", "ddd",
          "graphql", "rest", "rest api", "api", "apis", "kafka", "event driven", "message queue",
          "api gateway", "backend", "clean architecture", "design patterns", "solid",
          "scalability", "high availability", "caching", "redis", "database", "databases",
          "database design", "sql", "nosql", "enterprise", "modular", "testing", "maintainability",
          "distributed", "tech lead", "software architect", "blueprint", "plan", "planning",
          "structure", "big system", "large system", "company system", "big team",
          "work in a team", "organise code", "clean code", "messy code", "connect apps",
          "connect systems", "share data between apps", "banking system", "online banking",
          "hospital system", "airline system", "government system", "insurance system",
          "payment system", "login system", "user accounts", "user data", "save data",
          "store data", "connect", "integrate", "integration", "requirements", "uml", "diagrams",
          "technical lead", "plan before coding"
        ]
      },
      {
        "subjectCode": "SWE4304",
        "title": "Web Development & Frontend Frameworks",
        "allowedProgram": "SE",
        "credits": 3,
        "description": "Teaches HTML, CSS, JavaScript, and modern frameworks such as React for building responsive, accessible websites. Students design, build, and publish multi-page web applications. If you want to make your own website, online shop, or portfolio that looks good on any phone or browser, this is the course for you.",
        "tags": [
          "web", "web development", "web developer", "website", "websites", "webpage", "web pages",
          "frontend", "front end", "html", "css", "javascript", "typescript", "react", "vue",
          "angular", "nextjs", "tailwind", "bootstrap", "node", "nodejs", "responsive design",
          "browser", "browsers", "dom", "seo", "accessibility", "web design", "wordpress", "wix",
          "make a website", "make my own website", "my own website", "build a website",
          "create a website", "personal website", "portfolio", "portfolio website",
          "online portfolio", "online shop", "online store", "ecommerce", "e-commerce",
          "shopping website", "shopify", "small business website", "business website",
          "landing page", "blog", "blogging", "login page", "sign up page", "contact form",
          "buttons and menus", "look good on any screen", "works on any browser", "pages", "page",
          "links", "colours", "fonts", "show up on google", "google ranking", "domain name"
        ]
      },
      {
        "subjectCode": "SWE4305",
        "title": "Game Development",
        "allowedProgram": "SE",
        "credits": 3,
        "description": "Introduces game engines, game loops, 2D and 3D graphics, physics, level design, and basic multiplayer using Unity or Godot. Students design, build, and playtest a complete small game in teams. If you love playing games and want to make your own with characters, levels, and enemies, this is the course for you.",
        "tags": [
          "game", "games", "gaming", "game development", "game design", "game developer",
          "game dev", "unity", "unreal", "unreal engine", "godot", "c#", "c++", "2d game",
          "3d game", "3d", "2d", "graphics", "rendering", "shaders", "physics engine",
          "game engine", "level design", "game mechanics", "sprites", "character design", "npc",
          "multiplayer", "vr games", "ar games", "opengl", "video game", "video games",
          "make a game", "make my own game", "make my own video game", "play games",
          "playing games", "love games", "gamer", "gamers", "minecraft", "roblox", "fortnite",
          "mario", "pokemon", "pubg", "mobile games", "console games", "playstation", "xbox",
          "nintendo", "characters", "levels", "enemies", "bosses", "score", "points", "3d worlds",
          "explore worlds", "virtual world", "metaverse", "board game", "puzzle game",
          "platformer", "rpg", "fps", "indie game", "game jam", "fun", "entertainment"
        ]
      }
    ]
  };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = ELECTIVE_DB;
  }
  if (root) {
    root.ELECTIVE_DB = ELECTIVE_DB;
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
