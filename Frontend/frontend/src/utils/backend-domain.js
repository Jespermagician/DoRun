export async function getBackEndDomain() {
    const url = process.env.REACT_APP_BACKEND_URL;
    return url !== undefined ? url : "http://127.0.0.1:8000";
};
