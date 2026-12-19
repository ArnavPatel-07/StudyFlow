
# 🎓 StudyFlow
### Your Smart Companion for Learning, Planning & Productivity

StudyFlow is an AI-powered student productivity and learning platform designed to help students organize their academic activities, manage tasks, maintain consistency, and improve their study habits through intelligent learning tools.

The platform brings essential academic productivity features together in one place, providing students with a centralized workspace to plan, track, revise, and analyze their learning progress.

---

## ✨ Features

### 📊 Dashboard
- Personalized student dashboard.
- Overview of academic activities and progress.
- Daily study streak tracking.
- Quick access to essential study tools.

### 📝 Notes Management
- Create and manage study notes.
- Organize learning materials.
- Access saved notes from your workspace.

### ✅ Task Management
- Create and manage academic tasks.
- Track task completion.
- Organize pending work and deadlines.

### 📚 Revision
- Dedicated revision workspace.
- Tools to support consistent learning and revision.

### ⏱️ Study Timer
- Dedicated study timer.
- Support for structured study sessions.
- Helps maintain focus and study consistency.

### 👥 Study Groups
- Collaborative study workspace.
- Group-based learning and interaction.

### 🔔 Notifications
- In-app notification interface.
- Real-time communication support.

### 📈 Analytics
- Visualize study activity and productivity.
- Monitor learning consistency and progress.

### 🤖 AI Integration
- Hugging Face integration.
- Powered by Meta Llama 3.1 8B Instruct.
- AI capabilities integrated into the application.

### 🔐 Authentication
- User authentication.
- Account-based access to the platform.
- Student and role-based account handling.

---

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript |
| Build Tool | Vite |
| Backend | Node.js |
| API | REST API |
| Database | MongoDB Atlas |
| Real-time Communication | Socket.IO |
| AI Provider | Hugging Face |
| AI Model | Meta Llama 3.1 8B Instruct |
| Version Control | Git & GitHub |

---

## 🏗️ Architecture

StudyFlow follows a client-server architecture.

```text
                  STUDYFLOW
                      |
           +----------+----------+
           |                     |
        FRONTEND              BACKEND
           |                     |
     React + TypeScript       Node.js
           |                     |
          Vite               REST APIs
           |                     |
           +----------+----------+
                      |
                MongoDB Atlas
                      |
                Hugging Face
                      |
             Llama 3.1 8B Instruct
```

The frontend communicates with the backend through APIs, while MongoDB Atlas provides persistent data storage. AI-powered capabilities are supported through Hugging Face integration.

---

## 📁 Project Structure

```text
StudyFlow/
│
├── slp-client/
│   ├── src/
│   │   ├── components/
│   │   ├── lib/
│   │   └── routes/
│   ├── package.json
│   └── ...
│
├── slp-server/
│   ├── src/
│   │   └── server.js
│   ├── package.json
│   ├── .env
│   └── ...
│
├── .gitignore
└── README.md
```

---

## 🚀 Getting Started

Follow these instructions to run StudyFlow locally.

### Prerequisites

Make sure you have installed:

- [Node.js](https://nodejs.org/)
- npm
- [Git](https://git-scm.com/)
- MongoDB Atlas account
- Hugging Face account and required API credentials

### 1. Clone the Repository

```bash
git clone https://github.com/ArnavPatel-07/StudyFlow.git
```

Navigate into the project:

```bash
cd StudyFlow
```

### 2. Backend Setup

Navigate to the backend directory:

```bash
cd slp-server
```

Install dependencies:

```bash
npm install
```

Create a `.env` file in the backend directory and configure the required environment variables.

Example:

```env
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
HUGGINGFACE_API_KEY=your_huggingface_api_key
```

Replace these placeholders with your actual credentials and use the exact environment variable names expected by your backend code.

Start the backend development server:

```bash
npm run dev
```

### 3. Frontend Setup

Open another terminal and navigate to the frontend directory:

```bash
cd slp-client
```

Install dependencies:

```bash
npm install
```

Install Socket.IO client:

```bash
npm install socket.io-client
```

Start the frontend development server:

```bash
npm run dev
```

Open the local URL displayed in your terminal, usually:

```text
http://localhost:5173
```

---

## 🗄️ Database Configuration

StudyFlow uses MongoDB Atlas for cloud-based database storage.

To configure MongoDB:

1. Create a MongoDB Atlas account.
2. Create a database deployment.
3. Configure database access credentials.
4. Configure network access.
5. Copy the MongoDB connection string.
6. Add it to the backend `.env` file.

Never commit database credentials to GitHub.

---

## 🤖 AI Integration

StudyFlow integrates Hugging Face for AI-powered functionality.

**AI Configuration:**

- Provider: Hugging Face
- Model: `meta-llama/Llama-3.1-8B-Instruct`

The backend communicates with the AI provider using configured credentials.

AI services require valid credentials and network connectivity.

---

## 🔒 Security

Security considerations:

- Keep environment variables outside version control.
- Never expose API keys or database credentials.
- Use secure authentication practices.
- Configure MongoDB network access appropriately.
- Do not commit `.env` files or private credentials.

---

## 🔮 Future Enhancements

Potential improvements to StudyFlow include:

- Personalized AI-based study recommendations.
- Advanced learning analytics.
- Improved collaborative learning features.
- Enhanced revision and assessment tools.
- Calendar and academic schedule integration.
- Mobile-friendly learning experience.

---

## 👨‍💻 Author

**Arnav Patel**

B.Tech – Computer Science and Engineering (AI & ML)

GitHub: [@ArnavPatel-07](https://github.com/ArnavPatel-07)

Project Repository: [StudyFlow](https://github.com/ArnavPatel-07/StudyFlow)

---

## 📜 License

No open-source license has currently been specified for this project.

---

⭐ If you find StudyFlow interesting, consider starring the repository!
