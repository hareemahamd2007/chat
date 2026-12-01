
/* ==========================================
   PUNJAB CURRICULUM AI
   MAIN JAVASCRIPT
========================================== */

// GET HTML ELEMENTS

const classSelect = document.getElementById("classSelect");
const subjectSelect = document.getElementById("subjectSelect");
const chapterSelect = document.getElementById("chapterSelect");

const questionInput = document.getElementById("questionInput");
const chatMessages = document.getElementById("chatMessages");

const askBtn = document.getElementById("askBtn");
const voiceBtn = document.getElementById("voiceBtn");
const readBtn = document.getElementById("readBtn");

const statusText = document.getElementById("status");


// CHATBOT SETTINGS

let lastAnswer = "";
let isLoading = false;


// ==========================================
// 1. ADD CLASSES 1 TO 12
// ==========================================

function loadClasses() {

    classSelect.innerHTML =
        '<option value="">Choose Class</option>';

    for (let i = 1; i <= 12; i++) {

        const option = document.createElement("option");

        option.value = i;
        option.textContent = "Class " + i;

        classSelect.appendChild(option);
    }
}


// ==========================================
// 2. LOAD CHAPTERS
// ==========================================

function loadChapters() {

    chapterSelect.innerHTML =
        '<option value="">Choose Chapter</option>';

    for (let i = 1; i <= 20; i++) {

        const option = document.createElement("option");

        option.value = i;
        option.textContent = "Chapter " + i;

        chapterSelect.appendChild(option);
    }
}


// ==========================================
// 3. ADD MESSAGE TO CHAT
// ==========================================

function addMessage(message, type) {

    const messageDiv = document.createElement("div");

    messageDiv.className = "message " + type;

    messageDiv.textContent = message;

    chatMessages.appendChild(messageDiv);

    chatMessages.scrollTop = chatMessages.scrollHeight;
}


// ==========================================
// 4. ASK QUESTION
// ==========================================

async function askQuestion() {

    if (isLoading) return;

    const question = questionInput.value.trim();

    const selectedClass = classSelect.value;

    const selectedSubject = subjectSelect.value;

    const selectedChapter = chapterSelect.value;


    // CHECK INPUTS

    if (!selectedClass) {

        statusText.textContent = "Please select your class.";

        classSelect.focus();

        return;
    }

    if (!selectedSubject) {

        statusText.textContent = "Please select your subject.";

        subjectSelect.focus();

        return;
    }

    if (!question) {

        statusText.textContent = "Please write your question.";

        questionInput.focus();

        return;
    }


    // SHOW USER QUESTION

    addMessage(question, "user");

    questionInput.value = "";

    statusText.textContent = "Your AI assistant is thinking...";

    isLoading = true;

    askBtn.disabled = true;

    askBtn.textContent = "Please wait...";


    try {

        // CONNECT TO YOUR AI BACKEND

        const response = await fetch("/api/ask", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({

                class: selectedClass,

                subject: selectedSubject,

                chapter: selectedChapter,

                question: question

            })

        });


        // CHECK SERVER RESPONSE

        if (!response.ok) {

            throw new Error(
                "AI server is not connected. Please try again later."
            );
        }


        const data = await response.json();


        if (!data.answer) {

            throw new Error("The AI did not return an answer.");
        }


        // SAVE ANSWER

        lastAnswer = data.answer;


        // DISPLAY ANSWER

        addMessage(lastAnswer, "bot");

        statusText.textContent = "Answer received successfully!";


    } catch (error) {

        lastAnswer = "";

        addMessage(
            "Sorry! Your AI learning assistant is not connected yet. " +
            "Please connect your AI backend and Punjab textbook database.",
            "bot"
        );

        statusText.textContent = error.message;

        console.error("Chatbot Error:", error);

    } finally {

        isLoading = false;

        askBtn.disabled = false;

        askBtn.textContent = "Ask Question";
    }

}


// ==========================================
// 5. ASK BUTTON
// ==========================================

askBtn.addEventListener("click", askQuestion);


// ==========================================
// 6. ENTER KEY TO SEND QUESTION
// ==========================================

questionInput.addEventListener("keydown", function(event) {

    if (event.key === "Enter" && !event.shiftKey) {

        event.preventDefault();

        askQuestion();
    }

});


// ==========================================
// 7. READ ANSWER ALOUD
// ==========================================

function readAnswer() {

    if (!lastAnswer) {

        statusText.textContent = "There is no answer to read.";

        return;
    }


    if (!("speechSynthesis" in window)) {

        statusText.textContent =
            "Your browser does not support speech reading.";

        return;
    }


    // STOP PREVIOUS SPEECH

    window.speechSynthesis.cancel();


    // CREATE SPEECH

    const speech = new SpeechSynthesisUtterance(lastAnswer);

    speech.lang = "en-US";

    speech.rate = 0.9;

    speech.pitch = 1;

    speech.volume = 1;


    // PLAY SPEECH

    window.speechSynthesis.speak(speech);

    statusText.textContent = "Reading your answer...";

}


readBtn.addEventListener("click", readAnswer);


// ==========================================
// 8. VOICE INPUT
// ==========================================

function startVoiceInput() {

    const SpeechRecognition =
        window.SpeechRecognition ||
        window.webkitSpeechRecognition;


    if (!SpeechRecognition) {

        statusText.textContent =
            "Voice recognition is not supported. Try Chrome.";

        return;
    }


    const recognition = new SpeechRecognition();


    // LANGUAGE

    recognition.lang = "en-PK";

    recognition.continuous = false;

    recognition.interimResults = false;


    statusText.textContent = "Listening... Speak now!";

    voiceBtn.disabled = true;


    recognition.onresult = function(event) {

        const transcript =
            event.results[0][0].transcript;

        questionInput.value = transcript;

        statusText.textContent = "Your voice question is ready!";

    };


    recognition.onerror = function(event) {

        statusText.textContent =
            "Voice error: " + event.error;

    };


    recognition.onend = function() {

        voiceBtn.disabled = false;

    };


    try {

        recognition.start();

    } catch (error) {

        voiceBtn.disabled = false;

        statusText.textContent =
            "Could not start microphone. Please try again.";

    }

}


voiceBtn.addEventListener("click", startVoiceInput);


// ==========================================
// 9. INITIALIZE CHATBOT
// ==========================================

function initializeChatbot() {

    loadClasses();

    loadChapters();

    console.log(
        "Punjab Curriculum AI initialized successfully!"
    );

}


// START CHATBOT

initializeChatbot();


// ==========================================
// END OF SCRIPT
// PUNJAB CURRICULUM AI
// ==========================================
