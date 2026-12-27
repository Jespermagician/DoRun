import "./Dashboard.css";
import React, { useState, useEffect } from 'react';
import { IoHomeOutline } from "react-icons/io5";
import { useNavigate } from "react-router-dom";
import PageHeader from "../Components/PageHeader";
import { getCsrfToken } from "../utils/csrf";
import { getBackEndDomain } from "../utils/backend-domain";

const UserSettings = () => {
  const [userid, setUserid] = useState(Number);
  const [oldPwd, setOldPwd] = useState("");
  const [newPwd, setNewPwd] = useState("");
  const [nwdPwd2, setNewPwd2] = useState("");
  const [message, setMessage] = useState(""); // State for the message
  const [message_success, setMessage_sucess] = useState(""); // State for the message
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const navigate = useNavigate();
  

  useEffect(() => {
    const userid = localStorage.getItem("DoRunUserid");
    setUserid(userid);
    setMustChangePassword(
      localStorage.getItem("DoRunMustChangePassword") === "true"
    );
  }, []);

  const handleHome = () => {
    navigate("/home");
  };

  const changePassword = async (e) => {
    try {
      const csrfToken = await getCsrfToken();
      const backEndDomain = await getBackEndDomain();
      const response = await fetch(backEndDomain + "/api/reset-user-pwd", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrfToken,
        },
        credentials: "include",
        body: JSON.stringify({
          iduser: userid,
          oldPwd: oldPwd,
          newPwd: newPwd,
        }),
      });
  
      const data = await response.json();
      setMessage(data.message);  // <-- Nachricht immer aus Backend übernehmen
  
      if (!response.ok) {
        throw new Error(data.message || "Fehler beim Ändern des Passworts!");
      }
  
      return true;
  
    } catch (error) {
      console.error("Fehler beim Ändern des Passworts:", error);
      // setMessage hier NICHT nochmal nötig, weil es oben bereits gesetzt wurde
    }
  };
  

  const handlePasswordChange = async (e) => {
    setMessage(""); // Clear the message if everything is fine
    setMessage_sucess(""); // Clear the message if everything is fine
    e.preventDefault();
    if (newPwd !== nwdPwd2) {
      setMessage("Die Passwörter stimmen nicht überein.");
      return;
    }
    if (newPwd.length < 8) {
      setMessage("Das neue Passwort muss mindestens 8 Zeichen haben.");
      return;
    }
    const hasLetter = /[a-zA-Z]/.test(newPwd); // Prüft auf Buchstaben
    const hasNumber = /\d/.test(newPwd); // Prüft auf Zahlen
    const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(newPwd); // Prüft auf Sonderzeichen
    if (!hasLetter || !hasNumber || !hasSpecialChar) {
      setMessage("Das Passwort muss mindestens einen Buchstaben, eine Zahl und ein Sonderzeichen enthalten.");
      return;
    }

      if(await changePassword(e))
      {
        setMessage(""); // Clear the message if everything is fine
        setNewPwd("");
        setNewPwd2("");
        setOldPwd("");
        localStorage.removeItem("DoRunMustChangePassword");
        setMustChangePassword(false);
        setMessage_sucess("Passwort erfolgreich geändert!");
        const role = localStorage.getItem("DoRunRole");
        navigate(role === "1" || role === "2" ? "/admin" : "/home");
      }
  }
  

  

  return (
    <div>
      <div>
        {!mustChangePassword && (
          <button className="logout-btn" onClick={handleHome}>
            <IoHomeOutline /> Home
          </button>
        )}
      </div>

      <div className="dashboard-container">
        <PageHeader title={"Einstellungen"} />

        {mustChangePassword && (
          <p className="message">
            Sie verwenden das Standardpasswort. Bitte ändern Sie es jetzt, um
            fortzufahren.
          </p>
        )}

        <div className="pwd-change-section">
          <div className="form-section">
            <h3>Passwort ändern</h3>
            <form className="form-change-pwd" onSubmit={handlePasswordChange}>
              <div>
                <label className="form-label">Altes Passwort:</label>
                <input 
                  type="password" 
                  required 
                  value={oldPwd}
                  onChange={(e) => setOldPwd(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Neues Passwort:</label>
                <input 
                  type="password" 
                  required 
                  value={newPwd}
                  onChange={(e) => setNewPwd(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Neues Passwort wiederholen:</label>
                <input 
                  type="password" 
                  required 
                  value={nwdPwd2}
                  onChange={(e) => setNewPwd2(e.target.value)}
                />
              </div>
              {message && <p className="message">{message}</p>} {/* Conditionally render the message */}
              {message_success && <p className="message-success">{message_success}</p>} {/* Conditionally render the message */}
              <button className="pwd-submit-button" type="submit">Ändern</button>
            </form>
          </div>
          <div className="entry-list-section">
          </div>
        </div>

        <div className="content-section">
          {/* leer */}
        </div>
      </div>
    </div>
  );
};

export default UserSettings;