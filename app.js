// app.js
// المشروع: نظام متابعة مرضى الربو - تنفّس
var currentUser = null;
var userProfile = null;
var alertsList = [];
var lastData = null;
var selSeverity = '';
var selTriggers = [];

// روابط الـ api
var API_AUTH = 'api/auth.php';
var API_PROFILE = 'api/profile.php';
var API_ALERTS = 'api/alerts.php';
var cities = {
    "الرياض": { lat: 24.6877, lon: 46.7219 },
    "جدة": { lat: 21.4858, lon: 39.1925 },
    "مكة": { lat: 21.3891, lon: 39.8579 },
    "المدينة": { lat: 24.5247, lon: 39.5692 },
    "الدمام": { lat: 26.4207, lon: 50.0888 },
    "القاهرة": { lat: 30.0626, lon: 31.2497 },
    "الاسكندرية": { lat: 31.2001, lon: 29.9187 },
    "دبي": { lat: 25.2048, lon: 55.2708 },
    "ابوظبي": { lat: 24.4539, lon: 54.3773 },
    "الكويت": { lat: 29.3759, lon: 47.9774 },
    "عمان": { lat: 31.9539, lon: 35.9106 },
    "بيروت": { lat: 33.8886, lon: 35.4955 },
    "المنامة": { lat: 26.2154, lon: 50.5832 },
    "مسقط": { lat: 23.6139, lon: 58.5922 },
    "الدوحة": { lat: 25.2854, lon: 51.5310 },
    "بغداد": { lat: 33.3406, lon: 44.4009 },
    "دمشق": { lat: 33.5138, lon: 36.2920 },
    "تونس": { lat: 36.8190, lon: 10.1658 },
    "الجزائر": { lat: 36.7372, lon: 3.0865 },
    "الرباط": { lat: 33.9716, lon: -6.8498 },
}

function getWeatherText(code) {
    if (code == 0) return "صافي ☀️";
    if (code == 1) return "صافي غالبا 🌤️";
    if (code == 2) return "غيوم جزئية ⛅";
    if (code == 3) return "غائم 🌥️";
    if (code == 45 || code == 48) return "ضباب 🌫️";
    if (code >= 51 && code <= 55) return "رذاذ 🌦️";
    if (code >= 61 && code <= 65) return "مطر 🌧️";
    if (code >= 71 && code <= 77) return "ثلج ❄️";
    if (code >= 80 && code <= 82) return "زخات مطر 🌦️";
    if (code == 95) return "عاصفة رعدية ⛈️";
    return "غير معروف";
}

// تصنيف جودة الهواء
function getAQIInfo(aqi) {
    if (aqi <= 50) {
        return { text: "جيد ✅", color: "#4CAF50" };
    } else if (aqi <= 100) {
        return { text: "مقبول ✅", color: "#8BC34A" };
    } else if (aqi <= 150) {
        return { text: "غير صحي للحساسين ⚠️", color: "#FF9800" };
    } else if (aqi <= 200) {
        return { text: "غير صحي ⚠️", color: "#f44336" };
    } else {
        return { text: "خطر 🔴", color: "#9C27B0" };
    }
}
async function getCoords(cityName) {
    // اول شي نشوف هل المدينة موجودة عندنا
    if (cities[cityName]) {
        return cities[cityName];
    }

    // لو مو موجودة نجيبها من الانترنت
    var url = 'https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(cityName) + '&count=1&language=ar&format=json';
    var res = await fetch(url);
    var data = await res.json();

    if (!data.results || data.results.length == 0) {
        throw new Error('ما لقينا المدينة: ' + cityName);
    }

    return { lat: data.results[0].latitude, lon: data.results[0].longitude };
}

// جلب بيانات الطقس من open-meteo - مجاني ولا يحتاج api key
async function getWeather(lat, lon) {
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon;
    url = url + '&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code';
    url = url + '&wind_speed_unit=kmh&timezone=auto';

    var res = await fetch(url);
    var data = await res.json();
    var c = data.current;

    return {
        temp: Math.round(c.temperature_2m),
        feelsLike: Math.round(c.apparent_temperature),
        humidity: c.relative_humidity_2m,
        wind: Math.round(c.wind_speed_10m),
        condition: getWeatherText(c.weather_code)
    };
}

// جلب جودة الهواء
async function getAirQuality(lat, lon) {
    var url = 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=' + lat + '&longitude=' + lon;
    url = url + '&current=us_aqi,pm2_5,pm10,dust&timezone=auto';

    var res = await fetch(url);
    var data = await res.json();
    var c = data.current;

    return {
        aqi: Math.round(c.us_aqi || 0),
        pm25: Math.round(c.pm2_5 || 0),
        pm10: Math.round(c.pm10 || 0),
        dust: Math.round(c.dust || 0)
    };
}

// حساب درجة خطر نوبة الربو
// الحسابات مبنية على دراسات طبية عن العوامل المؤثرة على مرضى الربو
function calcRisk(data, profile) {
    var score = 0;

    // تأثير جودة الهواء
    if (data.aqi > 200) {
        score = score + 35;
    } else if (data.aqi > 150) {
        score = score + 25;
    } else if (data.aqi > 100) {
        score = score + 15;
    } else if (data.aqi > 50) {
        score = score + 8;
    }

    // تأثير الجسيمات الدقيقة pm2.5
    if (data.pm25 > 55) {
        score = score + 10;
    } else if (data.pm25 > 35) {
        score = score + 6;
    } else if (data.pm25 > 15) {
        score = score + 3;
    }

    // تأثير الحرارة والرطوبة
    if (data.temp > 40) {
        score = score + 10;
    } else if (data.temp > 35) {
        score = score + 5;
    } else if (data.temp < 8) {
        score = score + 7; // البرد الشديد يسبب مشاكل ايضا
    }

    if (data.humidity > 80) {
        score = score + 8;
    } else if (data.humidity > 65) {
        score = score + 4;
    }

    if (data.wind > 25) {
        score = score + 5;
    } else if (data.wind > 15) {
        score = score + 3;
    }

    // نضيف نقاط اضافية حسب محفزات المريض الشخصية
    var triggers = [];
    if (profile && profile.triggers) {
        triggers = profile.triggers;
    }

    if (triggers.indexOf('dust') >= 0 && data.pm10 > 50) score = score + 5;
    if (triggers.indexOf('pollution') >= 0 && data.aqi > 100) score = score + 5;
    if (triggers.indexOf('humidity') >= 0 && data.humidity > 65) score = score + 4;
    if (triggers.indexOf('cold') >= 0 && data.temp < 10) score = score + 5;

    // شدة الربو تأثر على الدرجة النهائية
    if (profile && profile.severity == 'severe') {
        score = score + 10;
    } else if (profile && profile.severity == 'moderate') {
        score = score + 5;
    }

    // العمر
    var age = 30;
    if (profile && profile.age) age = profile.age;
    if (age > 60 || age < 10) score = score + 5;
    if (score > 100) score = 100;
    score = Math.round(score);

    // تحديد مستوى الخطر
    var level, text, emoji;
    if (score < 35) {
        level = 'low';
        text = 'منخفض';
        emoji = '🟢';
    } else if (score < 65) {
        level = 'medium';
        text = 'متوسط';
        emoji = '🟡';
    } else {
        level = 'high';
        text = 'مرتفع';
        emoji = '🔴';
    }

    return { score: score, level: level, text: text, emoji: emoji };
}

function showTab(tab) {
    if (tab == 'login') {
        document.getElementById('loginForm').style.display = 'block';
        document.getElementById('registerForm').style.display = 'none';
        document.getElementById('tab1').classList.add('active');
        document.getElementById('tab2').classList.remove('active');
    } else {
        document.getElementById('loginForm').style.display = 'none';
        document.getElementById('registerForm').style.display = 'block';
        document.getElementById('tab1').classList.remove('active');
        document.getElementById('tab2').classList.add('active');
    }
}

async function login() {
    var email = document.getElementById('loginEmail').value.trim();
    var pass = document.getElementById('loginPassword').value;

    if (email == '' || pass == '') {
        showMsg('اكتب البريد وكلمة المرور');
        return;
    }

    showMsg('جاري الدخول...');

    try {
        var res = await callAPI(API_AUTH, 'POST', { action: 'login', email: email, password: pass });

        if (!res.success) {
            showMsg(res.message);
            return;
        }

        currentUser = res.user;
        userProfile = res.profile;
        alertsList = [];
        goToMain();

    } catch (e) {
        showMsg('حدث خطأ في الاتصال بالسيرفر');
    }
}

// دخول تجريبي للاختبار
function demoLogin() {
    currentUser = { id: 0, firstName: 'مستخدم', name: 'مستخدم تجريبي', email: 'demo@test.com' };
    userProfile = {
        age: 30,
        gender: 'male',
        severity: 'moderate',
        triggers: ['dust', 'pollution'],
        meds: 'Salbutamol',
        city: 'الرياض'
    };
    alertsList = [];
    goToMain();
    showMsg('انت في الوضع التجريبي - البيانات لن تحفظ');
}

async function register() {
    var first = document.getElementById('regFirst').value.trim();
    var last = document.getElementById('regLast').value.trim();
    var email = document.getElementById('regEmail').value.trim();
    var pass = document.getElementById('regPass').value;

    if (first == '' || email == '' || pass == '') {
        showMsg('اكتب كل البيانات المطلوبة');
        return;
    }

    if (pass.length < 6) {
        showMsg('كلمة المرور 6 احرف على الاقل');
        return;
    }

    showMsg('جاري انشاء الحساب...');

    try {
        var res = await callAPI(API_AUTH, 'POST', {
            action: 'register',
            first_name: first,
            last_name: last,
            email: email,
            password: pass
        });

        if (!res.success) {
            showMsg(res.message);
            return;
        }

        currentUser = res.user;
        alertsList = [];
        showMsg('تم انشاء الحساب 🎉');
        setTimeout(function() { openScreen('profileScreen'); }, 600);

    } catch (e) {
        showMsg('حدث خطأ في الاتصال');
    }
}

function pickSev(val, el) {
    selSeverity = val;
    var cards = document.querySelectorAll('.sev-card');
    for (var i = 0; i < cards.length; i++) {
        cards[i].classList.remove('selected');
    }
    el.classList.add('selected');
}

function toggleTrigger(el) {
    el.classList.toggle('on');
    var v = el.getAttribute('data-val');
    var i = selTriggers.indexOf(v);
    if (el.classList.contains('on')) {
        if (i < 0) selTriggers.push(v);
    } else {
        if (i >= 0) selTriggers.splice(i, 1);
    }
}

function goStep(n) {
    if (n == 2 && selSeverity == '') {
        showMsg('اختر شدة الربو اول');
        return;
    }

    var steps = document.querySelectorAll('[id^="step"]');
    for (var i = 0; i < steps.length; i++) {
        steps[i].style.display = 'none';
    }
    document.getElementById('step' + n).style.display = 'block';

    for (var i = 1; i <= 3; i++) {
        var dot = document.getElementById('s' + i);
        dot.classList.remove('active', 'done');
        if (i == n) dot.classList.add('active');
        if (i < n) dot.classList.add('done');
    }
}

async function saveProfile() {
    var age = document.getElementById('age').value;
    var city = document.getElementById('profileCity').value.trim();

    if (!age || city == '') {
        showMsg('اكتب العمر والمدينة');
        return;
    }

    var profileData = {
        age: parseInt(age),
        gender: document.getElementById('gender').value,
        severity: selSeverity || 'moderate',
        triggers: selTriggers,
        meds: document.getElementById('meds').value,
        city: city
    };


    if (currentUser && currentUser.id != 0) {
        try {
            var res = await callAPI(API_PROFILE, 'POST', profileData);
            if (!res.success) {
                showMsg(res.message);
                return;
            }
        } catch (e) {
            showMsg('حدث خطأ في الحفظ');
            return;
        }
    }

    userProfile = profileData;
    showMsg('تم حفظ ملفك الصحي 🎉');
    setTimeout(function() { goToMain(); }, 700);
}

async function goToMain() {
    openScreen('mainScreen');
    updateWelcome();
    startClock();
    if (currentUser && currentUser.id != 0) {
        try {
            var res = await callAPI(API_ALERTS, 'GET');
            if (res.success) {
                alertsList = res.alerts || [];
            }
        } catch (e) {}
    }

    updateAlertBadge();
    showProfileInfo();
    if (userProfile && userProfile.city) {
        document.getElementById('citySearch').value = userProfile.city;
        setTimeout(function() { startAnalysis(); }, 800);
    }
}

function updateWelcome() {
    var h = new Date().getHours();
    var greeting = '';

    if (h < 12) {
        greeting = 'صباح الخير';
    } else if (h < 17) {
        greeting = 'مساء الخير';
    } else {
        greeting = 'مساء النور';
    }

    var name = 'مستخدم';
    if (currentUser) {
        if (currentUser.firstName) {
            name = currentUser.firstName;
        } else if (currentUser.name) {
            name = currentUser.name.split(' ')[0];
        }
    }

    document.getElementById('welcomeMsg').textContent = greeting + '، ' + name + '! 👋';
    document.getElementById('userCircle').textContent = name.charAt(0) || 'م';
}

function startClock() {
    function tick() {
        var t = new Date().toLocaleTimeString('ar-SA', { hour: '2-digit', minute: '2-digit' });
        document.getElementById('clockDisplay').textContent = t;
    }
    tick();
    setInterval(tick, 30000);
}

function openPage(page) {
    var pages = document.querySelectorAll('.page');
    for (var i = 0; i < pages.length; i++) {
        pages[i].classList.remove('active');
    }
    var links = document.querySelectorAll('.nav-link');
    for (var i = 0; i < links.length; i++) {
        links[i].classList.remove('active');
    }

    document.getElementById('page-' + page).classList.add('active');
    event.currentTarget.classList.add('active');

    if (window.innerWidth < 768) toggleMenu();
    if (page == 'alerts') showAlerts();
    if (page == 'myprofile') showProfileInfo();
}

function openScreen(id) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) {
        screens[i].classList.remove('active');
    }
    document.getElementById(id).classList.add('active');
}

function toggleMenu() {
    document.getElementById('sidebar').classList.toggle('open');
}

async function logout() {
    try {
        await callAPI(API_AUTH, 'POST', { action: 'logout' });
    } catch (e) {}

    currentUser = null;
    userProfile = null;
    alertsList = [];
    lastData = null;
    openScreen('loginScreen');
    showMsg('تم تسجيل الخروج');
}

function quickSearch(city) {
    document.getElementById('citySearch').value = city;
    startAnalysis();
}

async function startAnalysis() {
    var city = document.getElementById('citySearch').value.trim();

    if (city == '') {
        showMsg('اكتب اسم المدينة');
        return;
    }
    document.getElementById('loadingDiv').style.display = 'block';
    document.getElementById('resultsDiv').style.display = 'none';
    document.getElementById('alertBox').style.display = 'none';
    document.getElementById('savedMsg').style.display = 'none';

    try {
        showMsg('⏳ جاري جلب البيانات...');


        var coords = await getCoords(city);


        var weather = await getWeather(coords.lat, coords.lon);
        var air = await getAirQuality(coords.lat, coords.lon);


        var data = {};
        for (var key in weather) data[key] = weather[key];
        for (var key in air) data[key] = air[key];

        lastData = { city: city, data: data };


        var risk = calcRisk(data, userProfile);


        showResults(city, data, risk);

        document.getElementById('loadingDiv').style.display = 'none';
        document.getElementById('resultsDiv').style.display = 'block';

        if (risk.level == 'high' || risk.level == 'medium') {
            document.getElementById('alertBox').style.display = 'block';
        }

        showMsg('✅ تم جلب البيانات');

    } catch (err) {
        document.getElementById('loadingDiv').style.display = 'none';
        showMsg('❌ ' + (err.message || 'فشل الاتصال'));
    }
}

function showResults(city, data, risk) {

    var bgColor = '#f1f8e9';
    if (risk.level == 'medium') bgColor = '#fff8e1';
    if (risk.level == 'high') bgColor = '#ffebee';
    document.getElementById('riskCard').style.background = bgColor;

    document.getElementById('cityName').textContent = '📍 ' + city;
    document.getElementById('analysisTime').textContent = new Date().toLocaleString('ar-SA');
    document.getElementById('riskEmoji').textContent = risk.emoji;
    document.getElementById('riskText').textContent = risk.text;

    var textColor = '#4CAF50';
    if (risk.level == 'medium') textColor = '#FF9800';
    if (risk.level == 'high') textColor = '#f44336';
    document.getElementById('riskText').style.color = textColor;

    var bar = document.getElementById('riskBar');
    bar.style.width = '0%';
    bar.style.background = textColor;
    setTimeout(function() {
        bar.style.width = risk.score + '%';
    }, 100);

    countUp('riskNum', 0, risk.score, 1000);


    document.getElementById('tempShow').textContent = data.temp + '°C (يبدو ' + data.feelsLike + '°C)';
    document.getElementById('humShow').textContent = data.humidity + '%';
    document.getElementById('windShow').textContent = data.wind + ' كم/س';
    document.getElementById('condShow').textContent = data.condition;
    var aqiInfo = getAQIInfo(data.aqi);
    countUp('aqiNum', 0, data.aqi, 1000);
    document.getElementById('aqiLabel').textContent = aqiInfo.text;
    document.getElementById('aqiCircle').style.borderColor = aqiInfo.color;
    document.getElementById('aqiNum').style.color = aqiInfo.color;
    document.getElementById('pm25Show').textContent = data.pm25 + ' μg/m³';
    document.getElementById('pm10Show').textContent = data.pm10 + ' μg/m³';

    showTips(risk.level, data);
}

function countUp(id, from, to, ms) {
    var el = document.getElementById(id);
    var start = Date.now();
    var timer = setInterval(function() {
        var p = (Date.now() - start) / ms;
        if (p > 1) p = 1;
        el.textContent = Math.round(from + (to - from) * p);
        if (p >= 1) clearInterval(timer);
    }, 16);
}

// النصائح الصحية حسب مستوى الخطر
var tipsData = {
    low: [
        '✅ جودة الهواء جيدة اليوم، يمكنك الخروج بشكل طبيعي',
        '🚶 النشاط البدني امن لكن احمل جهاز الاستنشاق معك',
        '💊 لا تنسى دواءك اليومي',
        '🌿 يوم مناسب للتمارين في الهواء الطلق'
    ],
    medium: [
        '⚠️ جودة الهواء متوسطة، قلل الخروج الزائد',
        '😷 لو خرجت، استخدم كمامة',
        '💊 احمل جهاز الاستنشاق الطارئ معك',
        '🪟 اغلق النوافذ وشغل المكيف',
        '🌡️ راقب اعراضك واكتب اي تغيير'
    ],
    high: [
        '🚨 خطر مرتفع! الافضل تقعد في البيت اليوم',
        '🫁 تجنب اي مجهود حتى المشي',
        '💊 خذ دواءك وحط الجهاز جنبك',
        '📞 قل لاحد من عيلتك عن وضعك',
        '🏠 اغلق كل الشبابيك والابواب',
        '🏥 لو احسست بضيق شديد، اتصل بالطوارئ فورا'
    ]
};

function showTips(level, data) {
    var tips = tipsData[level].slice();

    // نصائح اضافية حسب البيانات
    if (data.humidity > 70) {
        tips.push('💧 الرطوبة عالية (' + data.humidity + '%) - استخدم جهاز تخفيف الرطوبة');
    }
    if (data.wind > 20) {
        tips.push('🌬️ الرياح قوية - ابتعد عن الاماكن المكشوفة');
    }
    if (data.temp > 38) {
        tips.push('☀️ الحرارة مرتفعة (' + data.temp + '°C) - اشرب ماء كثير');
    }
    if (data.temp < 10) {
        tips.push('🧥 الجو بارد - البس ملابس دافية');
    }

    var box = document.getElementById('tipsBox');
    box.innerHTML = '';

    for (var i = 0; i < tips.length; i++) {
        var div = document.createElement('div');
        div.style.cssText = 'padding:10px 12px; background:#f9f9f9; border-radius:8px; margin-bottom:8px; font-size:14px; line-height:1.6;';
        div.textContent = tips[i];
        box.appendChild(div);
    }
}

async function saveAlert() {
    if (!lastData) {
        showMsg('مافي بيانات لحفظها');
        return;
    }

    var city = lastData.city;
    var data = lastData.data;
    var risk = calcRisk(data, userProfile);

    var alertObj = {
        city: city,
        riskScore: risk.score,
        level: risk.level,
        label: risk.text,
        temp: data.temp,
        humidity: data.humidity,
        wind: data.wind,
        aqi: data.aqi,
        pm25: data.pm25,
        condition: data.condition,
        date: new Date().toLocaleString('ar-SA')
    };

    if (currentUser && currentUser.id != 0) {
        try {
            var res = await callAPI(API_ALERTS, 'POST', alertObj);
            if (!res.success) {
                showMsg(res.message);
                return;
            }
            alertObj.id = res.id;
        } catch (e) {
            showMsg('حدث خطأ في الحفظ');
            return;
        }
    } else {
        alertObj.id = Date.now();
    }

    alertsList.unshift(alertObj);
    updateAlertBadge();

    document.getElementById('alertBox').style.display = 'none';
    document.getElementById('savedMsg').style.display = 'block';
    showMsg('✅ تم حفظ التنبيه');
}

function updateAlertBadge() {
    var n = 0;
    for (var i = 0; i < alertsList.length; i++) {
        if (alertsList[i].level == 'high') n++;
    }
    var badge = document.getElementById('alertCount');
    if (n > 0) {
        badge.textContent = n;
        badge.style.display = 'inline';
    } else {
        badge.style.display = 'none';
    }
}

function showAlerts() {
    var total = alertsList.length;
    var high = 0,
        medium = 0;
    var citySet = [];

    for (var i = 0; i < alertsList.length; i++) {
        if (alertsList[i].level == 'high') high++;
        if (alertsList[i].level == 'medium') medium++;
        if (citySet.indexOf(alertsList[i].city) < 0) citySet.push(alertsList[i].city);
    }

    var statsEl = document.getElementById('alertsStats');

    if (total == 0) {
        statsEl.innerHTML = '';
    } else {
        statsEl.innerHTML =
            '<div class="stat-mini"><div class="num" style="color:#f44336;">' + high + '</div><div class="lbl">خطر مرتفع</div></div>' +
            '<div class="stat-mini"><div class="num" style="color:#FF9800;">' + medium + '</div><div class="lbl">خطر متوسط</div></div>' +
            '<div class="stat-mini"><div class="num" style="color:#2196F3;">' + citySet.length + '</div><div class="lbl">مدن</div></div>';
    }

    var listEl = document.getElementById('alertsList');

    if (total == 0) {
        listEl.innerHTML = '<div style="text-align:center; padding:40px; color:#aaa;"><div style="font-size:40px;">📭</div><p style="margin-top:10px;">لا يوجد تنبيهات بعد</p></div>';
        return;
    }

    var html = '';
    for (var i = 0; i < alertsList.length; i++) {
        var a = alertsList[i];
        var badgeBg = a.level == 'high' ? 'background:#ffebee; color:#f44336;' : 'background:#fff8e1; color:#FF9800;';
        html += '<div class="alert-card">';
        html += '<div style="font-size:28px;">' + (a.level == 'high' ? '🔴' : '🟡') + '</div>';
        html += '<div style="flex:1;">';
        html += '<div style="font-weight:700; margin-bottom:3px;">📍 ' + a.city + ' - درجة الخطر: ' + a.riskScore + '/100</div>';
        html += '<div style="font-size:12px; color:#888;">🌡️ ' + a.temp + '°C | 💧 ' + a.humidity + '% | 🌫️ AQI: ' + a.aqi + '</div>';
        html += '<div style="font-size:12px; color:#aaa; margin-top:2px;">' + a.date + '</div>';
        html += '</div>';
        html += '<span style="padding:5px 10px; border-radius:15px; font-size:12px; font-weight:700; ' + badgeBg + '">' + a.label + '</span>';
        html += '</div>';
    }
    listEl.innerHTML = html;
}

function showProfileInfo() {
    var card = document.getElementById('profileInfo');

    if (!userProfile) {
        card.innerHTML = '<p style="text-align:center; color:#aaa; padding:20px;">لا يوجد ملف صحي</p>';
        return;
    }

    var genders = { male: 'ذكر', female: 'انثى', '': 'غير محدد' };
    var severities = { mild: '🟢 خفيف', moderate: '🟡 متوسط', severe: '🔴 شديد' };
    var triggerNames = { dust: 'الغبار', pollen: 'حبوب اللقاح', smoke: 'الدخان', cold: 'البرد', humidity: 'الرطوبة', exercise: 'الرياضة', pets: 'الحيوانات', pollution: 'التلوث' };

    var triggersArr = userProfile.triggers || [];
    var triggersStr = '';
    for (var i = 0; i < triggersArr.length; i++) {
        if (i > 0) triggersStr += '، ';
        triggersStr += triggerNames[triggersArr[i]] || triggersArr[i];
    }
    if (triggersStr == '') triggersStr = 'لم تحدد';

    var userName = '---';
    if (currentUser) {
        userName = currentUser.name || currentUser.firstName || '---';
    }

    card.innerHTML =
        makeRow('👤 الاسم', userName) +
        makeRow('📧 البريد', currentUser ? currentUser.email : '---') +
        makeRow('🎂 العمر', (userProfile.age || '--') + ' سنة') +
        makeRow('🧬 الجنس', genders[userProfile.gender] || 'غير محدد') +
        makeRow('🫁 شدة الربو', severities[userProfile.severity] || 'غير محدد') +
        makeRow('⚡ المحفزات', triggersStr) +
        makeRow('💊 الادوية', userProfile.meds || 'لم تذكر') +
        makeRow('📍 المدينة', userProfile.city || '---');
}

function makeRow(key, val) {
    return '<div style="display:flex; justify-content:space-between; padding:11px 12px; background:#f9f9f9; border-radius:8px; margin-bottom:8px; font-size:14px;">' +
        '<span style="color:#666;">' + key + '</span>' +
        '<span style="font-weight:600; color:#333;">' + val + '</span>' +
        '</div>';
}

function editMyProfile() {
    selSeverity = '';
    selTriggers = [];

    if (userProfile) {
        selSeverity = userProfile.severity || '';
        selTriggers = (userProfile.triggers || []).slice();
    }

    openScreen('profileScreen');
    goStep(1);

    setTimeout(function() {
        if (!userProfile) return;
        document.getElementById('age').value = userProfile.age || '';
        document.getElementById('gender').value = userProfile.gender || '';
        document.getElementById('meds').value = userProfile.meds || '';
        document.getElementById('profileCity').value = userProfile.city || '';

        var chips = document.querySelectorAll('.trigger-chip');
        for (var i = 0; i < chips.length; i++) {
            if (selTriggers.indexOf(chips[i].getAttribute('data-val')) >= 0) {
                chips[i].classList.add('on');
            }
        }
    }, 200);
}

async function callAPI(url, method, body) {
    var options = {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin'
    };
    if (body) {
        options.body = JSON.stringify(body);
    }
    var res = await fetch(url, options);
    var data = await res.json();
    return data;
}

function showMsg(msg) {
    var el = document.getElementById('toastMsg');
    el.textContent = msg;
    el.style.transform = 'translateX(-50%) translateY(0)';
    clearTimeout(el._t);
    el._t = setTimeout(function() {
        el.style.transform = 'translateX(-50%) translateY(100px)';
    }, 3000);
}
window.onload = function() {
    startClock();
};