# System Architecture Report
## Nexus Meet: Real-Time Video Conferencing & Collaboration Platform

**Date:** June 2026
**Role:** Senior Full Stack Architect
**Project Path:** `internship project/video_conferencing_platform`

---

## 1. Executive Summary
This document outlines the architectural decisions and technical implementation details for **Nexus Meet**, a robust, real-time video conferencing application built from scratch to emulate core features of industry standards like Zoom and Google Meet.

The system is designed for high performance, utilizing a modern **Node.js/Express MVC Backend**, a fully responsive **Vanilla JS Frontend**, and a highly optimized **WebRTC / Socket.io** signaling bridge for real-time peer-to-peer data and media exchange.

---

## 2. Technology Stack
- **Frontend Layer:** HTML5, CSS3 (Custom Variables, Flexbox/Grid), Vanilla JavaScript (ES6 Modules/Classes).
- **Backend API Layer:** Node.js, Express.js.
- **Database Layer:** MongoDB (Mongoose ODM).
- **Authentication:** JSON Web Tokens (JWT), bcrypt hashing.
- **Real-Time Communication (RTC):**
  - **Signaling:** Socket.io (WebSocket protocol fallback).
  - **Media Streaming:** WebRTC (`RTCPeerConnection`, `getUserMedia`, `getDisplayMedia`).
- **File Management:** Multer (DiskStorage strategy).
- **Security:** Helmet, CORS, Rate Limiting (ready for production).

---

## 3. Core System Architecture

### 3.1 Network Topology
The video calling module utilizes a **WebRTC Mesh Architecture**. In this topology, every participant establishes a direct Peer-to-Peer (P2P) connection with every other participant in the room.
- **Pros:** Ultra-low latency, no central media server required (cost-effective), end-to-end encrypted media.
- **Cons:** Scalability is practically limited to ~10-15 participants due to client-side CPU/bandwidth encoding constraints. For massive broadcast webinars, an SFU (Selective Forwarding Unit) would need to be introduced in Phase 2.

### 3.2 Database Schema (MongoDB)
- **User:** Manages authentication and profiles (`name`, `username`, `email`, `password`, `profilePic`).
- **Room:** Represents a meeting instance (`name`, `code` [unique 8-char hex], `host`, `participants[]`, `isLocked`).
- **FileShare:** Tracks shared assets (`room`, `uploadedBy`, `fileName`, `fileUrl`, `fileSize`).

### 3.3 Security Implementation
- **Data Protection:** Passwords are never stored in plaintext (hashed via bcrypt with a salt factor of 10).
- **Route Protection:** All backend routes except `/login` and `/register` are protected via a custom JWT `protect` middleware that validates the Bearer token in headers.
- **Header Hardening:** `helmet` is utilized to secure HTTP headers, preventing XSS and clickjacking.

---

## 4. Feature Implementation Breakdown

### 4.1 Authentication Flow
Client sends credentials -> Server validates via `bcrypt.compare` -> Server generates JWT signed with `JWT_SECRET` -> Client stores JWT and User Object in `localStorage` -> All subsequent requests attach `Authorization: Bearer <token>`.

### 4.2 WebRTC Signaling Lifecycle
1. User joins room: Client triggers Socket.io `join-room`.
2. Discovery: Server broadcasts `user-connected` to existing peers.
3. Offer Generation: Existing peers create an `RTCOffer` and send it through the Socket.io bridge.
4. Answer Generation: The new user receives the offer, sets `RemoteDescription`, and replies with an `RTCAnswer`.
5. ICE Candidates: Both clients concurrently exchange ICE Candidates (network routing data discovered via Google STUN servers) until the P2P connection successfully opens.

### 4.3 Collaborative Whiteboard
Implemented using the native HTML5 `<canvas>` API. Coordinates and stroke data (`x`, `y`, `color`, `size`) are captured on mouse/touch drag and emitted over Socket.io at a high frequency. To prevent stutter, the client draws locally instantly, while simultaneously broadcasting to others.

---

## 5. Deployment Readiness Strategy
The system is cleanly separated. 
To deploy to production:
1. Move `frontend/` to a CDN like **Vercel** or **Netlify**. Update `API_URL` to point to the backend domain.
2. Deploy `backend/` to a PaaS like **Render** or **Railway**. 
3. Switch `MONGO_URI` to a cloud **MongoDB Atlas** cluster.
4. Add TURN servers (e.g., Twilio or open-source Coturn) to the WebRTC `iceServers` array to guarantee P2P connectivity across restrictive enterprise firewalls.
