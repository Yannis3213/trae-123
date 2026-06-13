import { onMount } from "solid-js";
import { useNavigate } from "@solidjs/router";
import { getUser } from "@/lib/api";

export default function Home() {
  const navigate = useNavigate();

  onMount(() => {
    const user = getUser();
    if (!user) {
      navigate("/login");
    } else {
      navigate("/workbench");
    }
  });

  return <div></div>;
}
