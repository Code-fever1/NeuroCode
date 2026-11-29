import { Route, Routes } from 'react-router-dom';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/cart" />
      <Route path="/orders" />
    </Routes>
  );
}
