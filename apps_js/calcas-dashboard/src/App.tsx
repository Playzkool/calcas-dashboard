import { useEffect, useMemo, useState } from "react";
import { Box, CircularProgress, createTheme, CssBaseline, ThemeProvider } from "@mui/material";
import { Layout, type Page } from "./components/layout";
import { LoginPage } from "./components/login-page";
import { AccountPage } from "./components/account-page";
import { LegalRepresentativesList } from "./components/legal-representatives-list";
import { RegistrationPage } from "./components/registration-page";
import { RegistrationsList } from "./components/registrations-list";
import { CleaningCalendar } from "./components/cleaning-calendar";
import { CleaningDashboard } from "./components/cleaning-dashboard";
import { CleaningFamilies } from "./components/cleaning-families";
import { CleaningFamilyDetail } from "./components/cleaning-family-detail";
import { CleaningQuotas } from "./components/cleaning-quotas";
import { useAppDispatch, useAppSelector } from "./hooks";
import { fetchMe, logoutUser } from "./store/auth-slice";
import type { UserRole } from "./types";

const ROLE_DEFAULT_PAGE: Record<UserRole, Page> = {
    legal_representative: "registration",
    registration_supervisor: "registrations-list",
    menage_team: "cleaning-calendar",
};

function App() {
    const dispatch = useAppDispatch();
    const { status, user } = useAppSelector((s) => s.auth);

    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const [mode, setMode] = useState<"light" | "dark">(prefersDark ? "dark" : "light");
    const theme = useMemo(() => createTheme({ palette: { mode } }), [mode]);

    const [pageOverride, setPageOverride] = useState<Page | null>(null);
    const [selectedFamilyId, setSelectedFamilyId] = useState<number | null>(null);

    useEffect(() => { dispatch(fetchMe()); }, [dispatch]);

    // Page par défaut selon le rôle, sauf navigation explicite de l'utilisateur.
    const page: Page = pageOverride ?? (user ? ROLE_DEFAULT_PAGE[user.role] : "registration");

    const renderPage = (current: Page): React.ReactNode => {
        switch (current) {
            case "registration":
                return <RegistrationPage />;
            case "account":
                return <AccountPage />;
            case "registrations-list":
                return <RegistrationsList />;
            case "legal-representatives":
                return <LegalRepresentativesList />;
            case "cleaning-calendar":
                return <CleaningCalendar />;
            case "cleaning-dashboard":
                return (
                    <CleaningDashboard
                        onGoToCalendar={() => setPageOverride("cleaning-calendar")}
                        onGoToFamilies={() => setPageOverride("cleaning-families")}
                    />
                );
            case "cleaning-families":
                return (
                    <CleaningFamilies
                        onOpenFamily={(id) => {
                            setSelectedFamilyId(id);
                            setPageOverride("cleaning-family-detail");
                        }}
                    />
                );
            case "cleaning-family-detail":
                return (
                    <CleaningFamilyDetail
                        familyId={selectedFamilyId}
                        onBack={() => setPageOverride("cleaning-families")}
                    />
                );
            case "cleaning-quotas":
                return <CleaningQuotas />;
        }
    };

    let content: React.ReactNode;
    if (status === "idle" || status === "loading") {
        content = (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "100vh" }}>
                <CircularProgress />
            </Box>
        );
    } else if (status === "unauthenticated") {
        content = <LoginPage />;
    } else {
        content = (
            <Layout
                mode={mode}
                onToggleMode={() => setMode((m) => (m === "light" ? "dark" : "light"))}
                user={user!}
                onLogout={() => dispatch(logoutUser())}
                page={page}
                onNavigate={setPageOverride}
            >
                {renderPage(page)}
            </Layout>
        );
    }

    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            {content}
        </ThemeProvider>
    );
}

export default App;
