let currentToken = "";
let currentPassword = "";

function showTab(tabName) {
    document.querySelectorAll('.tab-content').forEach(div => div.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(tabName).classList.add('active');
    event.target.classList.add('active');
}

const uploadArea = document.getElementById('uploadArea');
const imageInput = document.getElementById('imageInput');
const imagePreview = document.getElementById('imagePreview');
const previewContainer = document.getElementById('previewContainer');

uploadArea.addEventListener('click', () => imageInput.click());
imageInput.addEventListener('change', function() {
    const file = this.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function(e) {
            imagePreview.src = e.target.result;
            previewContainer.classList.remove('hidden');
        }
        reader.readAsDataURL(file);
    }
});

// --- ENCRYPT ---
async function encryptImage() {
    const file = imageInput.files[0];
    const password = document.getElementById('encryptPassword').value;
    
    // 1. حساب الوقت الإجمالي بالدقائق
    const days = parseInt(document.getElementById('expDays').value) || 0;
    const hours = parseInt(document.getElementById('expHours').value) || 0;
    const mins = parseInt(document.getElementById('expMins').value) || 0;
    const totalMinutes = (days * 1440) + (hours * 60) + mins;

    const oneTimeView = document.getElementById('oneTimeView').checked;
    const allowDownload = document.getElementById('allowDownload').checked;
    const btn = document.querySelector('#encrypt .action-btn');

    if (!file) return alert("Please select an image!");

    btn.innerHTML = 'Processing...';
    btn.disabled = true;

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = async function() {
        try {
            const response = await fetch('/api/encrypt', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    image_data: reader.result, 
                    password, 
                    expiration_minutes: totalMinutes, // إرسال المجموع
                    one_time_view: oneTimeView,
                    allow_download: allowDownload
                })
            });

            const result = await response.json();
            
            if (result.success) {
                currentToken = result.token;
                currentPassword = password || "None";

                document.getElementById('uploadSection').classList.add('hidden');
                document.getElementById('resultArea').classList.remove('hidden');
                document.getElementById('generatedToken').innerText = result.token;
                
                document.getElementById('qrcode').innerHTML = ""; 
                new QRCode(document.getElementById("qrcode"), {
                    text: result.token,
                    width: 100,
                    height: 100,
                    correctLevel : QRCode.CorrectLevel.H
                });

            } else { alert("Error: " + result.error); }
        } catch (err) { alert("Something went wrong!"); } 
        finally {
            btn.innerHTML = '<i class="fas fa-shield-alt"></i> Encrypt Image';
            btn.disabled = false;
        }
    };
}

// --- DECRYPT ---
async function checkToken() {
    const token = document.getElementById('decryptToken').value.trim();
    if (!token) return alert("Enter Token!");

    const response = await fetch('/api/get-image', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token })
    });

    const result = await response.json();

    if (result.found) {
        if (result.has_password) {
            document.getElementById('passwordPrompt').classList.remove('hidden');
        } else {
            unlockImage(token, null);
        }
    } else { alert(result.message); }
}

async function unlockImage(tokenVal = null, passVal = null) {
    const token = tokenVal || document.getElementById('decryptToken').value.trim();
    const password = passVal || document.getElementById('decryptPassword').value;

    const response = await fetch('/api/unlock', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token, password: password })
    });

    const result = await response.json();

    if (result.success) {
        document.getElementById('decryptedImageArea').classList.remove('hidden');
        document.getElementById('passwordPrompt').classList.add('hidden');
        
        const img = document.getElementById('finalImage');
        img.src = result.image;
        
        // التحقق من السماح بالتحميل
        const downloadBtn = document.getElementById('downloadLink');
        if (result.allow_download) {
            downloadBtn.classList.remove('hidden');
            downloadBtn.href = result.image;
        } else {
            downloadBtn.classList.add('hidden');
        }

        setTimeout(async () => {
             const check = await fetch('/api/get-image', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ token: token })
            });
            const checkResult = await check.json();
            if(!checkResult.found) {
                document.getElementById('burnWarning').classList.remove('hidden');
            }
        }, 800);

    } else {
        alert(result.message);
    }
}

function copyToken() {
    navigator.clipboard.writeText(document.getElementById('generatedToken').innerText);
    alert("Token Copied!");
}

function downloadTxtFile() {
    const content = `CodePic Secure Key\nToken: ${currentToken}\nPassword: ${currentPassword}`;
    const blob = new Blob([content], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "CodePic_Key.txt";
    a.click();
}