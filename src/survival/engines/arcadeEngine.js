"use strict";

// Shim deprecated (Wave 5): engine hidup tinggal di src/arcade/arcadeEngine.js.
// Path survival lama dipertahankan satu wave agar importer lama tidak rusak.
module.exports = require("../../arcade/arcadeEngine");
