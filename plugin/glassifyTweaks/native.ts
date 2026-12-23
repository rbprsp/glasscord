/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ConnectSrc, CspPolicies } from "@main/csp";

import { HEART } from "./config";

if (HEART.relay) CspPolicies[HEART.relay] = ConnectSrc;
