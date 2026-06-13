var MAX_IMAGE_BYTES = 3300000;
var MAX_BASE64_LENGTH = 4400000;
var SESSION_LIFETIME_MS = 60 * 60 * 1000;
var SHEET_HEADERS = [
  "제출일",
  "보호센터명",
  "동물이름",
  "동물소개",
  "촬영자명",
  "봉사단체명",
  "드라이브폴더URL",
  "사진수"
];

function doPost(e) {
  try {
    var request = JSON.parse(e.postData.contents);
    assertSecret_(request.secret);
    if (request.version !== 1) throw new Error("Unsupported request version");

    var handlers = {
      health: health_,
      startSubmission: startSubmission_,
      uploadImage: uploadImage_,
      completeSubmission: completeSubmission_
    };
    if (!handlers[request.action]) throw new Error("Unknown action");

    return json_(handlers[request.action](request.payload || {}));
  } catch (error) {
    console.error(error && error.stack ? error.stack : error);
    return json_({ ok: false, error: "요청을 처리하지 못했습니다." });
  }
}

function health_() {
  var properties = PropertiesService.getScriptProperties();
  DriveApp.getFolderById(requiredProperty_(properties, "ROOT_FOLDER_ID"));
  SpreadsheetApp.openById(requiredProperty_(properties, "SPREADSHEET_ID"));
  requiredProperty_(properties, "UPLOAD_SESSION_SIGNING_SECRET");
  return { ok: true };
}

function startSubmission_(payload) {
  validateMetadata_(payload);
  rateLimit_(payload.requestFingerprint);

  return withScriptLock_(function() {
    var properties = PropertiesService.getScriptProperties();
    var root = DriveApp.getFolderById(
      requiredProperty_(properties, "ROOT_FOLDER_ID")
    );
    var now = new Date();
    var date = Utilities.formatDate(now, "Asia/Seoul", "yyyy-MM-dd");
    var timeLabel = Utilities.formatDate(now, "Asia/Seoul", "HHmmss");
    var dateFolder = getOrCreateFolder_(root, date);
    var shelter = getOrCreateFolder_(
      dateFolder,
      safeSegment_(payload.shelterName)
    );
    var animal = getOrCreateFolder_(shelter, safeSegment_(payload.animalName));
    var submissionFolder = getOrCreateFolder_(
      animal,
      safeSegment_(payload.photographerName)
    );
    var original = getOrCreateFolder_(submissionFolder, "original");
    var watermarked = getOrCreateFolder_(submissionFolder, "watermarked");
    var session = {
      submissionId: payload.submissionId,
      shelterName: payload.shelterName.trim(),
      animalName: payload.animalName.trim(),
      animalDescription: String(payload.animalDescription || "").trim(),
      photographerName: payload.photographerName.trim(),
      organizationName: String(payload.organizationName || "").trim(),
      photoCount: payload.photoCount,
      folderId: submissionFolder.getId(),
      folderUrl: submissionFolder.getUrl(),
      originalFolderId: original.getId(),
      watermarkedFolderId: watermarked.getId(),
      timeLabel: timeLabel,
      expiresAt: now.getTime() + SESSION_LIFETIME_MS
    };

    return {
      ok: true,
      uploadSession: signSession_(session),
      folderUrl: session.folderUrl,
      startedAt: now.toISOString()
    };
  });
}

function uploadImage_(payload) {
  var session = verifySession_(payload.uploadSession);
  if (payload.submissionId !== session.submissionId) {
    throw new Error("Submission mismatch");
  }
  if (
    !Number.isInteger(payload.photoIndex) ||
    payload.photoIndex < 0 ||
    payload.photoIndex >= session.photoCount
  ) {
    throw new Error("Invalid photo index");
  }
  if (payload.variant !== "original" && payload.variant !== "watermarked") {
    throw new Error("Invalid variant");
  }
  if (
    typeof payload.base64 !== "string" ||
    !payload.base64 ||
    payload.base64.length > MAX_BASE64_LENGTH
  ) {
    throw new Error("Invalid image payload");
  }

  var bytes = Utilities.base64Decode(payload.base64);
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error("Image too large");

  var folderId =
    payload.variant === "original"
      ? session.originalFolderId
      : session.watermarkedFolderId;
  var folder = DriveApp.getFolderById(folderId);
  var marker = operationMarker_(
    session.submissionId,
    payload.photoIndex,
    payload.variant
  );
  var existing = findFileByDescription_(folder, marker);
  if (existing) {
    return { ok: true, fileId: existing.getId(), reused: true };
  }

  var number = String(payload.photoIndex + 1).padStart(2, "0");
  var shortId = session.submissionId.replace(/-/g, "").slice(0, 8);
  var suffix = payload.variant === "watermarked" ? "_watermarked" : "";
  var fileName =
    session.timeLabel +
    "_" +
    shortId +
    "_photo_" +
    number +
    suffix +
    ".jpg";
  var blob = Utilities.newBlob(bytes, "image/jpeg", fileName);
  var file = folder.createFile(blob);
  file.setDescription(marker);

  return { ok: true, fileId: file.getId(), reused: false };
}

function completeSubmission_(payload) {
  var session = verifySession_(payload.uploadSession);
  if (payload.submissionId !== session.submissionId) {
    throw new Error("Submission mismatch");
  }

  return withScriptLock_(function() {
    assertAllFilesPresent_(session);

    var properties = PropertiesService.getScriptProperties();
    var spreadsheet = SpreadsheetApp.openById(
      requiredProperty_(properties, "SPREADSHEET_ID")
    );
    var sheetName = properties.getProperty("SHEET_NAME") || "업로드기록";
    var sheet =
      spreadsheet.getSheetByName(sheetName) ||
      spreadsheet.insertSheet(sheetName);
    ensureHeaders_(sheet);

    var submissions =
      spreadsheet.getSheetByName("_submissions") ||
      spreadsheet.insertSheet("_submissions");
    if (submissions.getLastRow() === 0) {
      submissions.appendRow(["submissionId"]);
    }
    var existing = submissions
      .createTextFinder(session.submissionId)
      .matchEntireCell(true)
      .findNext();
    if (existing) return { ok: true, duplicate: true };

    sheet.appendRow([
      new Date(),
      session.shelterName,
      session.animalName,
      session.animalDescription,
      session.photographerName,
      session.organizationName,
      session.folderUrl,
      session.photoCount
    ]);
    submissions.appendRow([session.submissionId]);
    submissions.hideSheet();

    return { ok: true, duplicate: false };
  });
}

function validateMetadata_(payload) {
  var uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(String(payload.submissionId || ""))) {
    throw new Error("Invalid submission ID");
  }
  validateText_(payload.shelterName, 80, true);
  validateText_(payload.animalName, 80, true);
  validateText_(payload.animalDescription || "", 500, false);
  validateText_(payload.photographerName, 60, true);
  validateText_(payload.organizationName || "", 80, false);
  if (
    payload.directPhotoConsent !== true ||
    payload.promotionConsent !== true
  ) {
    throw new Error("Consent required");
  }
  if (payload.honeypot !== "") throw new Error("Bot rejected");
  if (
    !Number.isInteger(payload.photoCount) ||
    payload.photoCount < 1 ||
    payload.photoCount > 10
  ) {
    throw new Error("Invalid photo count");
  }
  if (!/^[0-9a-f]{64}$/.test(String(payload.requestFingerprint || ""))) {
    throw new Error("Invalid request fingerprint");
  }
}

function validateText_(value, maximum, required) {
  var text = String(value || "").trim();
  if ((required && !text) || text.length > maximum) {
    throw new Error("Invalid text");
  }
}

function rateLimit_(fingerprint) {
  var cache = CacheService.getScriptCache();
  var key = "rate:" + fingerprint;
  var count = Number(cache.get(key) || "0");
  if (count >= 60) throw new Error("Rate limit exceeded");
  cache.put(key, String(count + 1), 3600);
}

function safeSegment_(value) {
  var segment = String(value)
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!segment) throw new Error("Invalid folder name");
  return segment.slice(0, 100);
}

function getOrCreateFolder_(parent, name) {
  var folders = parent.getFoldersByName(name);
  return folders.hasNext() ? folders.next() : parent.createFolder(name);
}

function operationMarker_(submissionId, photoIndex, variant) {
  return submissionId + ":" + photoIndex + ":" + variant;
}

function findFileByDescription_(folder, marker) {
  var files = folder.getFiles();
  while (files.hasNext()) {
    var file = files.next();
    if (file.getDescription() === marker) return file;
  }
  return null;
}

function indexFilesByDescription_(folder) {
  var indexed = {};
  var files = folder.getFiles();
  while (files.hasNext()) {
    var file = files.next();
    var marker = file.getDescription();
    if (!marker) continue;

    if (!indexed[marker]) {
      indexed[marker] = file;
      continue;
    }

    try {
      file.setTrashed(true);
    } catch (error) {
      console.warn("Duplicate cleanup failed: " + marker);
    }
  }
  return indexed;
}

function assertAllFilesPresent_(session) {
  var indexed = {
    original: indexFilesByDescription_(
      DriveApp.getFolderById(session.originalFolderId)
    ),
    watermarked: indexFilesByDescription_(
      DriveApp.getFolderById(session.watermarkedFolderId)
    )
  };

  ["original", "watermarked"].forEach(function(variant) {
    for (var index = 0; index < session.photoCount; index += 1) {
      var marker = operationMarker_(
        session.submissionId,
        index,
        variant
      );
      if (!indexed[variant][marker]) {
        throw new Error("Missing image");
      }
    }
  });
}

function ensureHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(SHEET_HEADERS);
    sheet.setFrozenRows(1);
    return;
  }

  var legacyHeaders = [
    "제출일",
    "보호센터명",
    "아이이름",
    "촬영자명",
    "단체명",
    "드라이브폴더URL",
    "사진수"
  ];
  var currentHeaders = sheet
    .getRange(1, 1, 1, legacyHeaders.length)
    .getValues()[0];
  if (JSON.stringify(currentHeaders) === JSON.stringify(legacyHeaders)) {
    sheet.insertColumnAfter(3);
    sheet.getRange(1, 1, 1, SHEET_HEADERS.length).setValues([SHEET_HEADERS]);
  }
}

function signSession_(session) {
  var json = JSON.stringify(session);
  var body = Utilities.base64EncodeWebSafe(
    json,
    Utilities.Charset.UTF_8
  ).replace(/=+$/, "");
  return body + "." + hmac_(body);
}

function verifySession_(token) {
  var parts = String(token || "").split(".");
  if (parts.length !== 2 || !safeEqual_(parts[1], hmac_(parts[0]))) {
    throw new Error("Invalid upload session");
  }
  var json = Utilities.newBlob(
    Utilities.base64DecodeWebSafe(parts[0])
  ).getDataAsString();
  var session = JSON.parse(json);
  if (Date.now() > session.expiresAt) {
    throw new Error("Expired upload session");
  }
  return session;
}

function hmac_(value) {
  var secret = requiredProperty_(
    PropertiesService.getScriptProperties(),
    "UPLOAD_SESSION_SIGNING_SECRET"
  );
  return Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(value, secret)
  ).replace(/=+$/, "");
}

function safeEqual_(left, right) {
  if (!left || !right || left.length !== right.length) return false;
  var mismatch = 0;
  for (var index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return mismatch === 0;
}

function requiredProperty_(properties, name) {
  var value = properties.getProperty(name);
  if (!value) throw new Error("Missing Script Property: " + name);
  return value;
}

function assertSecret_(actual) {
  var expected = PropertiesService.getScriptProperties().getProperty(
    "SHARED_SECRET"
  );
  if (!safeEqual_(String(actual || ""), String(expected || ""))) {
    throw new Error("Unauthorized");
  }
}

function withScriptLock_(operation) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return operation();
  } finally {
    lock.releaseLock();
  }
}

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(
    ContentService.MimeType.JSON
  );
}
